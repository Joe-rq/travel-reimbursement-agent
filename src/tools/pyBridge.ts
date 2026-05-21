import { exec } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const execAsync = promisify(exec);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');

export interface OcrResult {
  _page_num: number;
  date?: string;
  time?: string;
  amount?: number;
  origin?: string;
  destination?: string;
  vehicleNumber?: string;
  category: '城际交通' | '市内交通' | '酒店住宿' | '其他';
  subCategory?: string;
  seatClass?: string;
  vendor?: string;
  distanceKm?: number;
  description?: string;
}

export class PyBridge {
  private pythonExe: string;
  private processorSrc: string;

  constructor() {
    this.processorSrc = process.env.INVOICE_PROCESSOR_SRC
      || path.resolve(projectRoot, 'engines/invoice-processor/src');
    this.pythonExe = process.env.PYTHON_PATH
      || path.resolve(projectRoot, 'engines/invoice-processor/.venv/Scripts/python.exe');

    if (!fs.existsSync(this.pythonExe)) {
      this.pythonExe = 'python';
    }
  }

  /**
   * 将 PDF 各页转换为 base64 编码的 PNG 图片
   */
  async convertPdfToImages(pdfPath: string, dpi = 200): Promise<string[]> {
    // Use a temp script file to avoid shell escaping issues with inline Python
    const script = `
import sys, base64, json, fitz
sys.path.insert(0, r'${this.processorSrc}')
from utils.pdf_converter import pdf_page_to_png_bytes
doc = fitz.open(r'${pdfPath}')
pages = []
for i in range(len(doc)):
    png_bytes = pdf_page_to_png_bytes(r'${pdfPath}', i, dpi=${dpi})
    pages.append(base64.b64encode(png_bytes).decode())
doc.close()
sys.stdout.buffer.write(json.dumps(pages).encode())
`;

    const tmpScript = path.resolve(projectRoot, '.tmp_pdf_convert.py');
    fs.writeFileSync(tmpScript, script, 'utf8');

    try {
      const { stdout, stderr } = await execAsync(
        `"${this.pythonExe}" "${tmpScript}"`,
        { maxBuffer: 50 * 1024 * 1024 },
      );
      if (stderr && stderr.includes('Error')) {
        console.warn(`[PyBridge] PDF conversion warning: ${stderr}`);
      }
      return JSON.parse(stdout.trim()) as string[];
    } catch (error: any) {
      throw new Error(`PDF 转图片失败: ${pdfPath} — ${error.message}`);
    } finally {
      // Clean up temp script
      try { fs.unlinkSync(tmpScript); } catch { /* ignore */ }
    }
  }

  /**
   * 生成 A4 拼接装订 PDF
   */
  async generateMergedPdf(inputDirs: string[], outputPath: string): Promise<string> {
    const inputDirsStr = inputDirs.map(d => `r'${d}'`).join(', ');
    const command = `"${this.pythonExe}" -c "
import sys
sys.path.insert(0, r'${this.processorSrc}')
from export.pdf_layout import layout_invoices
try:
    result = layout_invoices([${inputDirsStr}], r'${outputPath}')
    print(result)
except Exception as e:
    print('ERROR:', str(e))
"`;

    try {
      const { stdout } = await execAsync(command);
      if (stdout.includes('ERROR:')) {
        throw new Error(stdout.trim());
      }
      return stdout.trim();
    } catch (error: any) {
      throw new Error(`[PyBridge Layout Error] ${error.message}`);
    }
  }
}
