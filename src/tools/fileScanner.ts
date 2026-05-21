import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface ScannedFile {
  absolutePath: string;
  relativePath: string;
  filename: string;
  sizeBytes: number;
  md5: string;
  invoiceDate?: string;      // YYYY-MM-DD extracted from filename or metadata
  invoiceAmount?: number;    // extracted from filename (e.g. 260520_19.97_...)
  vendor?: string;
  isItinerary: boolean;      // contains "行程单"
  category: '城际交通' | '市内交通' | '酒店住宿' | '截图证明' | '未知';
}

export interface ScanWarning {
  type: 'DUPLICATION' | 'MISPLACED_DATE' | 'MISSING_MATCH';
  message: string;
  severity: 'WARNING' | 'ERROR';
  file: string;
}

export class FileScanner {
  /**
   * Compute MD5 hash of a file
   */
  getFileMd5(filePath: string): string {
    const buffer = fs.readFileSync(filePath);
    return crypto.createHash('md5').update(buffer).digest('hex');
  }

  /**
   * Parse filename details: e.g. "260520_19.97_厦门任我行网络科技有限公司_行程单.pdf"
   * Format usually: [YYMMDD]_[Amount]_[Vendor](_行程单).pdf or dzfp_[Number]_[Vendor]_[YYYYMMDDHHMMSS].pdf
   */
  parseFilename(filename: string): Partial<ScannedFile> {
    const ext = path.extname(filename).toLowerCase();
    const nameWithoutExt = path.basename(filename, ext);
    const isItinerary = nameWithoutExt.includes('行程单');
    
    // Pattern 1: YYMMDD_Amount_Vendor
    // e.g. "260520_19.97_厦门任我行网络科技有限公司.pdf"
    const pattern1 = /^(\d{6})_([\d\.]+)_([^_]+)(_行程单)?$/;
    const match1 = nameWithoutExt.match(pattern1);
    if (match1) {
      const yy = match1[1].slice(0, 2);
      const mm = match1[1].slice(2, 4);
      const dd = match1[1].slice(4, 6);
      const amount = parseFloat(match1[2]);
      const vendor = match1[3];
      return {
        invoiceDate: `20${yy}-${mm}-${dd}`,
        invoiceAmount: amount,
        vendor,
        isItinerary,
        category: filename.includes('铁路') || filename.includes('机票') || filename.includes('行程单') && !isItinerary ? '城际交通' : '市内交通'
      };
    }

    // Pattern 2: dzfp_Number_Vendor_YYYYMMDDHHMMSS
    // e.g. dzfp_26422000001154888671_武汉舒捷酒店管理有限公司_20260401132149.pdf
    const pattern2 = /^dzfp_\d+_([^_]+)_(\d{8})\d*$/;
    const match2 = nameWithoutExt.match(pattern2);
    if (match2) {
      const vendor = match2[1];
      const yyyymmdd = match2[2];
      const y = yyyymmdd.slice(0, 4);
      const m = yyyymmdd.slice(4, 6);
      const d = yyyymmdd.slice(6, 8);
      return {
        invoiceDate: `${y}-${m}-${d}`,
        vendor,
        isItinerary: false,
        category: vendor.includes('酒店') || vendor.includes('宾馆') || vendor.includes('住宿') ? '酒店住宿' : '未知'
      };
    }

    // Screenshots
    if (ext === '.jpg' || ext === '.png' || ext === '.jpeg') {
      return {
        isItinerary: false,
        category: '截图证明'
      };
    }

    return {
      isItinerary: false,
      category: '未知'
    };
  }

  /**
   * Resolve a possibly abbreviated directory path by fuzzy-matching
   * the last segment against actual subdirectories (prefix match).
   * e.g. "...\884803" matches "...\884803-2026.3.15-2026.3.27"
   */
  resolveDispatchDir(dirPath: string): string {
    if (fs.existsSync(dirPath)) return dirPath;

    const parent = path.dirname(dirPath);
    const targetPrefix = path.basename(dirPath);

    if (!fs.existsSync(parent)) return dirPath; // let caller handle the error

    const candidates = fs.readdirSync(parent)
      .filter(name => name.startsWith(targetPrefix) && fs.statSync(path.join(parent, name)).isDirectory())
      .sort(); // deterministic ordering

    if (candidates.length === 1) return path.join(parent, candidates[0]);
    if (candidates.length > 1) {
      // Multiple matches — warn but pick the first one
      console.warn(`[FileScanner] 多个目录匹配 "${targetPrefix}"，使用: ${candidates[0]}`);
      return path.join(parent, candidates[0]);
    }

    return dirPath; // no match, return original and let caller handle
  }

  /**
   * Scan a dispatch folder
   */
  scanDirectory(dirPath: string): ScannedFile[] {
    const resolved = this.resolveDispatchDir(dirPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Directory does not exist: ${dirPath}`);
    }
    dirPath = resolved;

    const files = fs.readdirSync(dirPath);
    const scannedFiles: ScannedFile[] = [];

    for (const file of files) {
      const absPath = path.join(dirPath, file);
      const stat = fs.statSync(absPath);
      if (stat.isDirectory()) continue; // skip nested directories for now

      const md5 = this.getFileMd5(absPath);
      const meta = this.parseFilename(file);
      
      let category = meta.category || '未知';
      if (category === '未知') {
        // Fallback checks
        if (file.includes('铁路') || file.includes('火车') || file.includes('机票') || file.includes('行程单') && !meta.isItinerary) {
          category = '城际交通';
        } else if (file.includes('酒店') || file.includes('公寓') || file.includes('舒捷') || file.includes('住宿')) {
          category = '酒店住宿';
        } else if (file.includes('网约车') || file.includes('滴滴') || file.includes('吉利') || file.includes('首汽') || file.includes('车费')) {
          category = '市内交通';
        }
      }

      scannedFiles.push({
        absolutePath: absPath,
        relativePath: file,
        filename: file,
        sizeBytes: stat.size,
        md5,
        invoiceDate: meta.invoiceDate,
        invoiceAmount: meta.invoiceAmount,
        vendor: meta.vendor,
        isItinerary: meta.isItinerary || false,
        category
      });
    }

    return scannedFiles;
  }

  /**
   * Perform global scanning across multiple dispatch directories to identify:
   * - MD5 duplicated files (which should be warning the user)
   * - Misplaced files whose dates fall completely outside the dispatch window
   */
  auditGlobalFiles(dispatchDirs: { path: string; dispatchId: string; start: string; end: string }[]): {
    warnings: ScanWarning[];
    deduplicatedFiles: Map<string, ScannedFile[]>; // md5 -> ScannedFile[]
  } {
    const md5Map = new Map<string, ScannedFile[]>();
    const warnings: ScanWarning[] = [];

    for (const dir of dispatchDirs) {
      const resolvedPath = this.resolveDispatchDir(dir.path);
      if (!fs.existsSync(resolvedPath)) continue;

      const files = this.scanDirectory(resolvedPath);
      const startMs = new Date(dir.start).getTime();
      const endMs = new Date(dir.end).getTime();

      for (const file of files) {
        // Deduplication check
        if (!md5Map.has(file.md5)) {
          md5Map.set(file.md5, []);
        }
        md5Map.get(file.md5)!.push({ ...file, relativePath: `${dir.dispatchId}/${file.filename}` });

        // Date sanity check (if invoice date is parsed)
        // Wait: The invoice issue date might be after travel (so invoiceDate > end is normal).
        // But what if invoiceDate < start (e.g. invoice was issued BEFORE the business trip)? That is impossible!
        if (file.invoiceDate) {
          const invMs = new Date(file.invoiceDate).getTime();
          if (invMs < startMs - 2 * 24 * 3600 * 1000) { // allow 2 days buffer for prep
            warnings.push({
              type: 'MISPLACED_DATE',
              message: `文件【${file.filename}】的开票日期（${file.invoiceDate}）早于派遣开始日期（${dir.start}），极可能属于前一次出差！`,
              severity: 'ERROR',
              file: file.absolutePath
            });
          }
          
          // If invoice date is extremely late (e.g. more than 3 months after dispatch end), give warning
          if (invMs > endMs + 90 * 24 * 3600 * 1000) {
            warnings.push({
              type: 'MISPLACED_DATE',
              message: `文件【${file.filename}】的开票日期（${file.invoiceDate}）晚于派遣结束日期超过 90 天，请确认系统是否允许填报！`,
              severity: 'WARNING',
              file: file.absolutePath
            });
          }
        }
      }
    }

    // Populate duplication warnings
    for (const [md5, files] of md5Map.entries()) {
      if (files.length > 1) {
        const locations = files.map(f => f.relativePath).join(' 和 ');
        warnings.push({
          type: 'DUPLICATION',
          message: `检测到完全一致的重复发票存在于：${locations}。智能体将只保留一份，避免你重复报销被系统风控退单！`,
          severity: 'WARNING',
          file: files[0].absolutePath
        });
      }
    }

    return { warnings, deduplicatedFiles: md5Map };
  }
}
