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
}

export class PyBridge {
  private pythonExe: string;
  private processorSrc: string;

  constructor() {
    // Read from env vars, fallback to sibling project relative path
    this.processorSrc = process.env.INVOICE_PROCESSOR_SRC
      || path.resolve(projectRoot, 'engines/invoice-processor/src');
    this.pythonExe = process.env.PYTHON_PATH
      || path.resolve(projectRoot, 'engines/invoice-processor/.venv/Scripts/python.exe');

    if (!fs.existsSync(this.pythonExe)) {
      this.pythonExe = 'python';
    }
  }

  /**
   * Run the Python classifier/extractor for a given PDF invoice or itinerary
   */
  async extractInvoiceData(pdfPath: string): Promise<OcrResult[]> {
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
