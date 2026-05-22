/**
 * OCR 引擎 — 基于 pi-ai 视觉模型的发票数据提取
 *
 * 流程：分类 → PDF→图片 → 逐页调用视觉模型 → JSON 解析 → OcrResult[]
 */

import path from 'path';
import { complete, Model, Context, AssistantMessage } from '@mariozechner/pi-ai';
import { OcrResult } from './pyBridge.js';
import { classifyInvoiceType, InvoiceType } from './invoiceClassifier.js';
import { getPrompt, getSystemPrompt } from './ocrPrompts.js';
import { PyBridge } from './pyBridge.js';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export class OcrError extends Error {
  constructor(
    message: string,
    public readonly pdfPath: string,
    public readonly page?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'OcrError';
  }
}

export class InvoiceOcr {
  private pyBridge: PyBridge;

  constructor(
    private model: Model<"openai-completions">,
    pyBridge?: PyBridge,
  ) {
    this.pyBridge = pyBridge || new PyBridge();
  }

  /**
   * 从 PDF 提取发票数据（主入口）
   */
  async extract(pdfPath: string): Promise<OcrResult[]> {
    const classification = classifyInvoiceType(path.basename(pdfPath));
    const pageImages = await this.pyBridge.convertPdfToImages(pdfPath);

    if (pageImages.length === 0) {
      return [];
    }

    const prompt = getPrompt(classification.type);
    const allResults: OcrResult[] = [];

    for (let i = 0; i < pageImages.length; i++) {
      const responseText = await this.callWithRetry(prompt, pageImages[i], pdfPath, i);
      const parsed = this.parseResponse(responseText, classification);

      for (const record of parsed) {
        allResults.push({
          ...record,
          _page_num: i + 1,
          category: record.category || classification.category,
          subCategory: record.subCategory || classification.subCategory,
        });
      }

      // 页间延迟避免 429
      if (i < pageImages.length - 1) {
        await sleep(2000);
      }
    }

    return allResults;
  }

  /**
   * 带重试的视觉模型调用
   */
  private async callWithRetry(
    prompt: string,
    base64Image: string,
    pdfPath: string,
    pageNum: number,
    maxRetries = 3,
  ): Promise<string> {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const context: Context = {
          systemPrompt: getSystemPrompt(),
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image', data: base64Image, mimeType: 'image/png' },
            ],
            timestamp: Date.now(),
          }],
        };

        const response: AssistantMessage = await complete(this.model, context, {
          apiKey: process.env.ZHIPU_API_KEY,
        });

        // Extract text from response content
        const textParts = response.content
          .filter((c): c is { type: 'text'; text: string } => c.type === 'text')
          .map(c => c.text);

        return textParts.join('');
      } catch (error: any) {
        const isRetryable = /429|502|503|Too Many Requests|rate/i.test(error.message);
        if (isRetryable && attempt < maxRetries) {
          const delay = 2000 * Math.pow(2, attempt);
          console.warn(`[InvoiceOcr] API 限流 (尝试 ${attempt + 1}/${maxRetries})，等待 ${delay}ms...`);
          await sleep(delay);
          continue;
        }
        throw new OcrError(
          `Vision API 失败 (${attempt + 1}次尝试): ${error.message}`,
          pdfPath, pageNum + 1, { cause: error },
        );
      }
    }
    throw new Error('unreachable');
  }

  /**
   * 解析模型响应为 OcrResult 数组
   */
  private parseResponse(
    responseText: string,
    classification: ReturnType<typeof classifyInvoiceType>,
  ): Partial<OcrResult>[] {
    const jsonStr = this.extractJson(responseText);
    if (!jsonStr) {
      console.warn(`[InvoiceOcr] 模型返回空结果，类型: ${classification.type}`);
      return [];
    }

    try {
      const data = JSON.parse(jsonStr);
      if (!Array.isArray(data)) {
        console.warn(`[InvoiceOcr] 模型返回非数组: ${typeof data}`);
        return [];
      }
      return data as Partial<OcrResult>[];
    } catch (e: any) {
      console.warn(`[InvoiceOcr] JSON 解析失败: ${e.message}`);
      return [];
    }
  }

  /**
   * 从模型响应中提取 JSON 字符串
   * 处理: markdown 围栏、截断 JSON、裸 JSON
   */
  private extractJson(text: string): string | null {
    if (!text || !text.trim()) return null;

    // 尝试提取 markdown 围栏中的 JSON
    const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
    if (fenceMatch) {
      return this.repairTruncatedJson(fenceMatch[1].trim());
    }

    // 尝试找裸 JSON 数组
    const arrayMatch = text.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      return this.repairTruncatedJson(arrayMatch[0]);
    }

    // 尝试找裸 JSON 对象
    const objectMatch = text.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      return `[${this.repairTruncatedJson(objectMatch[0])}]`;
    }

    return null;
  }

  /**
   * 修复被截断的 JSON
   */
  private repairTruncatedJson(json: string): string {
    // 尝试直接解析
    try {
      JSON.parse(json);
      return json;
    } catch { /* continue to repair */ }

    // 如果不以 ] 结尾，截断到最后一个完整对象
    if (!json.trim().endsWith(']')) {
      const lastBrace = json.lastIndexOf('}');
      if (lastBrace > 0) {
        const repaired = json.substring(0, lastBrace + 1) + '\n]';
        try {
          JSON.parse(repaired);
          return repaired;
        } catch { /* give up */ }
      }
    }

    return json;
  }
}
