import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';

const execAsync = promisify(exec);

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
}

export class PyBridge {
  private pythonExe: string;
  private processorSrc: string;

  constructor() {
    // Default paths based on the siblings monorepo layout
    this.pythonExe = `D:\\03resource\\_Projects\\invoice-processor\\.venv\\Scripts\\python.exe`;
    this.processorSrc = `D:\\03resource\\_Projects\\invoice-processor\\src`;
    
    // Fallback detection
    if (!fs.existsSync(this.pythonExe)) {
      this.pythonExe = 'python'; // fallback to path
    }
  }

  /**
   * Run the Python classifier/extractor for a given PDF invoice or itinerary
   */
  async extractInvoiceData(pdfPath: string): Promise<OcrResult[]> {
    const scriptPath = path.resolve('D:\\03resource\\_Projects\\invoice-processor\\src\\ai_extractor.py');
    
    // Command line construction to run extractor
    // We execute the python script with the path to the pdf file
    const command = `"${this.pythonExe}" -c "
import sys
sys.path.insert(0, r'${this.processorSrc}')
from ai_extractor import AIExtractor
import json
try:
    extractor = AIExtractor()
    records = extractor.extract_from_pdf(r'${pdfPath}')
    print(json.dumps(records, ensure_ascii=False))
except Exception as e:
    print(json.dumps({'error': str(e)}))
"`;

    try {
      const { stdout, stderr } = await execAsync(command);
      if (stderr && stderr.includes('Error')) {
        console.error(`[PyBridge Warning] Python stderr: ${stderr}`);
      }
      
      const parsed = JSON.parse(stdout.trim());
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      return parsed as OcrResult[];
    } catch (error: any) {
      console.error(`[PyBridge Error] Failed to extract PDF: ${pdfPath}. Error: ${error.message}`);
      // Fallback: parse basic metadata from filename or return empty list
      return [];
    }
  }

  /**
   * Run the Python PDF Layout engine to compile A4 print-ready PDFs
   */
  async generateMergedPdf(inputDirs: string[], outputPath: string): Promise<string> {
    const layoutScript = `D:\\03resource\\_Projects\\invoice-processor\\src\\export\\pdf_layout.py`;
    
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
