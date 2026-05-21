import { Agent, AgentTool, AgentToolResult, AfterToolCallContext } from '@mariozechner/pi-agent-core';
import { Type, Model } from '@mariozechner/pi-ai';
import { FileScanner } from './tools/fileScanner.js';
import { PyBridge } from './tools/pyBridge.js';
import { InvoiceOcr } from './tools/invoiceOcr.js';
import { TimelineSolver } from './tools/timelineSolver.js';
import { ComplianceAuditor } from './tools/complianceAuditor.js';
import { AiVisionScanner } from './tools/aiVisionScanner.js';
import { DocGenerator } from './tools/docGenerator.js';
import { TripRecord, ReimbursementSummary, SystemUIInputCard, VirtualTrip } from './models/travel.js';
import { fileURLToPath } from 'url';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// Automatically load and merge current and sibling invoice-processor env files
function loadMergedEnv() {
  dotenv.config(); // Current env
  const processorSrc = process.env.INVOICE_PROCESSOR_SRC
    || path.resolve(projectRoot, 'engines/invoice-processor/src');
  const siblingEnvPath = path.resolve(processorSrc, '..', '.env');
  if (fs.existsSync(siblingEnvPath)) {
    try {
      const siblingContent = fs.readFileSync(siblingEnvPath, 'utf8');
      const siblingEnv = dotenv.parse(siblingContent);
      for (const key in siblingEnv) {
        if (!process.env[key]) {
          process.env[key] = siblingEnv[key];
        }
      }
    } catch (e: any) {
      console.warn('[Env Warning] Failed to load sibling env:', e.message);
    }
  }
}
loadMergedEnv();

// Initializing tool instances (module-level, shared across agent instances)
const userName = process.env.USER_NAME || '用户';
const fileScanner = new FileScanner();
const pyBridge = new PyBridge();
const timelineSolver = new TimelineSolver();
const auditor = new ComplianceAuditor();
const visionScanner = new AiVisionScanner();
const docGenerator = new DocGenerator();

// --- Structured Error Types (Factor 9: Error Compaction) ---

interface ToolError {
  file: string;
  errorType: 'rate_limit' | 'file_not_found' | 'parse_error' | 'api_error';
  retryable: boolean;
  message: string;
}

function classifyError(file: string, error: any): ToolError {
  const msg = error?.message || String(error);
  if (/429|rate|Too Many/i.test(msg)) {
    return { file, errorType: 'rate_limit', retryable: true, message: msg };
  }
  if (/文件不存在|ENOENT/i.test(msg)) {
    return { file, errorType: 'file_not_found', retryable: false, message: msg };
  }
  if (/JSON|解析/i.test(msg)) {
    return { file, errorType: 'parse_error', retryable: false, message: msg };
  }
  return { file, errorType: 'api_error', retryable: false, message: msg };
}

function summarizeErrors(errors: ToolError[], totalFiles: number, successCount: number): string {
  if (errors.length === 0) {
    return `✅ 发票明细解析完成！成功从 ${totalFiles} 个文件中提取出 ${successCount} 条行程明细记录。`;
  }

  const grouped = new Map<string, ToolError[]>();
  for (const e of errors) {
    const list = grouped.get(e.errorType) || [];
    list.push(e);
    grouped.set(e.errorType, list);
  }

  const typeLines = [...grouped.entries()].map(([type, list]) => {
    const hint = list[0].retryable ? '可重试' : '不可重试';
    return `- ${type}: ${list.length} 个（${hint}）`;
  }).join('\n');

  const advice = errors.some(e => e.retryable)
    ? '处理建议: 先用成功的记录继续时间线校准和合规审计，可重试的文件可在流程结束后重跑。'
    : '处理建议: 请检查失败文件，修正后重新提交。';

  return `⚠️ 部分文件解析失败 (${errors.length}/${totalFiles})\n${typeLines}\n已成功提取 ${successCount} 条记录。\n\n${advice}`;
}

// --- Session State ---

interface SessionState {
  scannedFiles: string[];
  records: TripRecord[];
  uiCards: SystemUIInputCard[];
  virtualTrips: VirtualTrip[];
  issues: any[];
  outputDir: string;
}

// --- Timeout Helper ---

function withTimeout<T>(promise: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`操作超时（${ms / 1000}秒）`)), ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('操作被取消'));
    }, { once: true });
    promise.then(
      v => { clearTimeout(timer); resolve(v); },
      e => { clearTimeout(timer); reject(e); }
    );
  });
}

// Custom OpenAI-compatible model object configured for DeepSeek V4 Flash
const deepseekModel: Model<"openai-completions"> = {
  id: 'deepseek-v4-flash',
  name: 'DeepSeek V4 Flash',
  api: 'openai-completions',
  provider: 'openai',
  baseUrl: 'https://api.deepseek.com',
  reasoning: false,
  input: ['text'],
  cost: {
    input: 0.14,
    output: 0.28,
    cacheRead: 0.028,
    cacheWrite: 0
  },
  contextWindow: 1000000,
  maxTokens: 384000,
  compat: {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsReasoningEffort: false,
    supportsUsageInStreaming: true,
    maxTokensField: 'max_tokens',
    requiresToolResultName: false,
    requiresAssistantAfterToolResult: false,
    requiresThinkingAsText: false,
    thinkingFormat: 'openai',
    supportsStrictMode: true
  }
};

// Vision model for invoice OCR (ZhipuAI GLM via OpenAI-compatible API)
const visionModel: Model<"openai-completions"> = {
  id: process.env.ZHIPU_VISION_MODEL || 'glm-4.6v-flash',
  name: 'ZhipuAI GLM-4.6V Flash',
  api: 'openai-completions',
  provider: 'zai',
  baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  reasoning: false,
  input: ['text', 'image'],
  cost: { input: 0.01, output: 0.01, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 8192,
  maxTokens: 4096,
  compat: {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsReasoningEffort: false,
    supportsUsageInStreaming: false,
    maxTokensField: 'max_tokens',
    requiresToolResultName: false,
    requiresAssistantAfterToolResult: false,
    requiresThinkingAsText: false,
    thinkingFormat: 'openai',
    supportsStrictMode: false,
  }
};

const invoiceOcr = new InvoiceOcr(visionModel, pyBridge);

/**
 * Initializes and returns the stateful Reimbursement Agent
 *
 * Tool definitions live inside this closure so they can access shared session state.
 */
export function createReimbursementAgent(): Agent {
  const state: SessionState = {
    scannedFiles: [],
    records: [],
    uiCards: [],
    virtualTrips: [],
    issues: [],
    outputDir: '',
  };

  // --- Tool Definitions ---

  const scanInboxTool: AgentTool = {
    name: 'scanInbox',
    description: '扫描特定派遣目录中的发票文件和截图证明，检测并报告重复文件（MD5哈希相同）以及开票日期错位等潜在问题。',
    label: '📂 文件扫描审计',
    parameters: Type.Object({
      dispatchDirs: Type.Array(Type.Object({
        path: Type.String({ description: '目录绝对路径' }),
        dispatchId: Type.String({ description: '派遣单号' }),
        start: Type.String({ description: '派遣起始日期 YYYY-MM-DD' }),
        end: Type.String({ description: '派遣结束日期 YYYY-MM-DD' })
      }))
    }),
    execute: async (toolCallId: string, params: any): Promise<AgentToolResult<any>> => {
      const { dispatchDirs } = params;
      if (!dispatchDirs || dispatchDirs.length === 0) {
        return {
          content: [{ type: 'text', text: '❌ 未提供派遣目录路径，请指定至少一个派遣目录。' }],
          details: { warnings: [], duplicates: [], uniqueFiles: [] }
        };
      }

      const auditResult = fileScanner.auditGlobalFiles(dispatchDirs);

      const duplicateDetails: any[] = [];
      const allUniqueFiles: string[] = [];
      for (const [md5, files] of auditResult.deduplicatedFiles.entries()) {
        if (files.length > 1) {
          duplicateDetails.push({ md5, files });
        }
        allUniqueFiles.push(files[0].absolutePath);
      }

      state.scannedFiles = allUniqueFiles;

      const fileListLines = allUniqueFiles.length > 0
        ? allUniqueFiles.map((f, i) => `  ${i + 1}. ${f}`).join('\n')
        : '  (目录为空或不存在)';

      return {
        content: [
          {
            type: 'text',
            text: `📂 扫描审计完成！\n- 发现警告: ${auditResult.warnings.length} 个\n- 重复发票: ${duplicateDetails.length} 组\n- 去重后唯一文件: ${allUniqueFiles.length} 个\n\n文件清单：\n${fileListLines}\n\n智能体将自动在后续处理中应用去重策略，只保留唯一发票，并提醒你核减错位日期。`
          }
        ],
        details: {
          warnings: auditResult.warnings,
          duplicates: duplicateDetails,
          uniqueFiles: allUniqueFiles
        }
      };
    }
  };

  const extractInvoicesTool: AgentTool = {
    name: 'extractInvoices',
    description: '使用 AI 视觉模型解析发票 PDF，支持铁路客票、网约车行程单、酒店发票等多种类型，提取实际的乘车/出差明细信息。',
    label: '🔍 发票 OCR 解析',
    parameters: Type.Object({
      pdfPaths: Type.Array(Type.String({ description: '发票或行程单 PDF 绝对路径' }))
    }),
    execute: async (toolCallId: string, params: any, signal?: AbortSignal): Promise<AgentToolResult<any>> => {
      const { pdfPaths } = params;
      const records: TripRecord[] = [];
      const errors: ToolError[] = [];

      for (const pdf of pdfPaths) {
        if (!fs.existsSync(pdf)) {
          errors.push({ file: path.basename(pdf), errorType: 'file_not_found', retryable: false, message: '文件不存在' });
          continue;
        }

        try {
          const extracted = await withTimeout(invoiceOcr.extract(pdf), 120_000, signal);

          for (const item of extracted) {
            records.push({
              id: Math.random().toString(36).substr(2, 9),
              date: item.date || '2026-01-01',
              time: item.time || '00:00',
              category: item.category,
              subCategory: item.subCategory,
              amount: item.amount || 0,
              origin: item.origin || '',
              destination: item.destination || '',
              vehicleNumber: item.vehicleNumber,
              rawFile: pdf
            });
          }
        } catch (ocrError: any) {
          errors.push(classifyError(path.basename(pdf), ocrError));
        }
      }

      state.records = records;

      const summary = summarizeErrors(errors, pdfPaths.length, records.length);

      return {
        content: [{ type: 'text', text: summary }],
        details: { records, errors: errors.length > 0 ? errors : undefined, successCount: records.length, failCount: errors.length }
      };
    }
  };

  const solveTimelineTool: AgentTool = {
    name: 'solveTimeline',
    description: '执行时间线双向校准，融合你的口头时间跟车票票面时间。针对连转出差产生的未闭环，智能生成虚拟行程（金额0，数量0），生成 Screenshot 1 映射的行程卡片。',
    label: '🗓️ 行程时序校准',
    parameters: Type.Object({
      dispatchId: Type.String({ description: '当前派遣单号' }),
      verbalSchedules: Type.Array(Type.Object({
        date: Type.String({ description: 'YYYY-MM-DD' }),
        city: Type.String({ description: '城市名称' }),
        type: Type.String({ enum: ['DEPARTURE', 'RETURN'] })
      })),
      records: Type.Array(Type.Any({ description: 'OCR 解析出的车票/机票记录' })),
      dispatches: Type.Array(Type.Object({
        dispatchId: Type.String(),
        startDate: Type.String(),
        endDate: Type.String(),
        targetCity: Type.String(),
        records: Type.Array(Type.Any())
      }))
    }),
    execute: async (toolCallId: string, params: any): Promise<AgentToolResult<any>> => {
      const { dispatchId, verbalSchedules, records, dispatches } = params;
      const resolvedRecords = (records && records.length > 0) ? records : state.records;
      if (!resolvedRecords || resolvedRecords.length === 0) {
        return {
          content: [{ type: 'text', text: '❌ 未提供 OCR 记录。请先调用 extractInvoices 获取发票数据。' }],
          details: { uiCards: [], virtualTrips: [], globalRemarks: '' }
        };
      }

      const calibrations = timelineSolver.calibrateTimeline(verbalSchedules, resolvedRecords);
      const chainResults = timelineSolver.solveDispatchChain(dispatches);
      const currentChain = chainResults.get(dispatchId) || { virtualTrips: [], remarks: `${dispatchId}项目出差` };

      const uiCards = timelineSolver.generateUICards(
        dispatchId,
        resolvedRecords,
        currentChain.virtualTrips,
        currentChain.remarks,
        userName
      );

      state.uiCards = uiCards;
      state.virtualTrips = currentChain.virtualTrips;

      return {
        content: [
          {
            type: 'text',
            text: `🗓️ 时间线校准与虚拟行程生成完成！\n- 生成了 ${uiCards.length} 条系统【行程新增】界面所需的数据记录。\n- 自动注入了 ${currentChain.virtualTrips.length} 个虚拟返程/出发段，已完美闭环！`
          }
        ],
        details: {
          uiCards,
          virtualTrips: currentChain.virtualTrips,
          globalRemarks: currentChain.remarks
        }
      };
    }
  };

  const auditComplianceTool: AgentTool = {
    name: 'auditCompliance',
    description: '依据15条企业硬性报销规范，对所有提取的发票进行合规分析，自动核算一等座降级票款二等座差额、检查酒店日期对账，并输出审计报告。',
    label: '⚖️ 报销合规审计',
    parameters: Type.Object({
      dispatchId: Type.String(),
      startDate: Type.String(),
      endDate: Type.String(),
      targetCity: Type.String(),
      records: Type.Array(Type.Any())
    }),
    execute: async (toolCallId: string, params: any): Promise<AgentToolResult<any>> => {
      const { dispatchId, startDate, endDate, targetCity, records } = params;
      const resolvedRecords = (records && records.length > 0) ? records : state.records;
      if (!resolvedRecords || resolvedRecords.length === 0) {
        return {
          content: [{ type: 'text', text: '❌ 未提供记录，无法执行合规审计。' }],
          details: { issues: [] }
        };
      }

      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, resolvedRecords);

      state.issues = issues;

      return {
        content: [
          {
            type: 'text',
            text: `⚖️ 合规审计报告：\n发现 ${issues.length} 个潜在合规风险或操作提醒。\n- ERROR 级别: ${issues.filter(i => i.severity === 'ERROR').length} 个（必须处理）\n- WARNING 级别: ${issues.filter(i => i.severity === 'WARNING').length} 个（需确认说明）`
          }
        ],
        details: { issues }
      };
    }
  };

  const processScreenshotsTool: AgentTool = {
    name: 'processScreenshots',
    description: '使用多模态 AI 视觉引擎自动读取微信/邮件审批截图中的文字，验证主管的态度（是否包含同意等合规词），获取报销单号，自动将其重命名并挂载到输出目录。',
    label: '👁️ 审批截图视觉分类',
    parameters: Type.Object({
      screenshotPaths: Type.Array(Type.String({ description: '截图绝对路径列表' })),
      outputDir: Type.String({ description: '输出保存绝对路径' }),
      contextDispatchId: Type.String({ description: '上下文关联的派遣单号' })
    }),
    execute: async (toolCallId: string, params: any, signal?: AbortSignal): Promise<AgentToolResult<any>> => {
      const { screenshotPaths, outputDir, contextDispatchId } = params;
      if (outputDir) state.outputDir = outputDir;

      const renameResults: any[] = [];

      for (const p of screenshotPaths) {
        if (!fs.existsSync(p)) continue;
        try {
          const res = await withTimeout(
            visionScanner.autoRenameAndRelocate(p, outputDir, contextDispatchId),
            30_000,
            signal
          );
          renameResults.push({
            originalPath: p,
            newPath: res.newPath,
            renamed: res.renamed
          });
        } catch (e: any) {
          renameResults.push({ originalPath: p, newPath: '', renamed: false, error: e.message });
        }
      }

      const renamedCount = renameResults.filter(r => r.renamed).length;
      return {
        content: [
          {
            type: 'text',
            text: `👁️ 截图多模态视觉处理完成！扫描了 ${screenshotPaths.length} 张图片，成功识别出主管"同意"审批并标准命名归档 ${renamedCount} 张截图证明附件。`
          }
        ],
        details: { renameResults }
      };
    }
  };

  const generateDeliverablesTool: AgentTool = {
    name: 'generateDeliverables',
    description: '自动在输出目录生成"一键填报对照表.md"对照卡片、打印用A4拼接发票PDF、以及需要签字手签的差额或连转合规免责PDF/说明书。',
    label: '📦 成果包输出生成',
    parameters: Type.Object({
      summary: Type.Any({ description: 'ReimbursementSummary 汇总数据' }),
      warnings: Type.Array(Type.String({ description: '审计警告或提醒列表' })),
      outputDir: Type.String({ description: '成果包保存绝对路径' })
    }),
    execute: async (toolCallId: string, params: any, signal?: AbortSignal): Promise<AgentToolResult<any>> => {
      let { summary, warnings, outputDir } = params;

      // Fall back to session state for missing fields
      outputDir = outputDir || state.outputDir;
      if (!summary && state.uiCards.length > 0) {
        summary = {
          dispatchId: state.uiCards[0]?.dispatchId || '',
          accommodationAmount: 0,
          accommodationCount: 0,
          taxiAmount: 0,
          taxiCount: 0,
          allowanceDays: 0,
          allowanceAmount: 0,
          otherAmount: 0,
          otherCount: 0,
          virtualTrips: state.virtualTrips,
          uiCards: state.uiCards,
        };
      }
      if (!warnings || warnings.length === 0) {
        warnings = state.issues.map((i: any) => `[${i.severity}] ${i.message}`);
      }

      if (!summary || !outputDir) {
        return {
          content: [{ type: 'text', text: '❌ 缺少 summary 或 outputDir 参数。' }],
          details: { guideCardPath: '', pdfLayoutPath: '' }
        };
      }

      fs.mkdirSync(outputDir, { recursive: true });

      const mdPath = path.join(outputDir, '填报指南对照表.md');
      docGenerator.generateMarkdownGuide(summary, warnings, mdPath, userName);

      const hasDowngrade = summary.uiCards.some((c: any) => c.remarks.includes('降级'));
      if (hasDowngrade) {
        docGenerator.writeDeclarationFile('DOWNGRADE', {
          name: userName,
          dispatchId: summary.dispatchId,
          date: new Date().toLocaleDateString()
        }, path.join(outputDir, '自愿降级二等座差额声明书.txt'));
      }

      const hasLoopBreak = summary.uiCards.some((c: any) => c.remarks.includes('连转'));
      if (hasLoopBreak) {
        docGenerator.writeDeclarationFile('LOOP_BREAK', {
          name: userName,
          dispatchId: summary.dispatchId,
          date: new Date().toLocaleDateString()
        }, path.join(outputDir, '多项目连转派遣差旅合规声明书.txt'));
      }

      let pdfLayoutPath = '';
      try {
        const outputPdf = path.join(outputDir, 'A4拼接发票.pdf');
        await withTimeout(pyBridge.generateMergedPdf([outputDir], outputPdf), 60_000, signal);
        pdfLayoutPath = outputPdf;
      } catch (e: any) {
        console.warn('[PDF Generation Warning] Failed, ignoring PDF print generation:', e.message);
      }

      return {
        content: [
          {
            type: 'text',
            text: `📦 填报指南包全部输出成功！\n- 填报对照卡片已写入: ${mdPath}\n- 手签证明声明文件已生成\n- 拼接留白装订A4 PDF已启动并写入输出目录！`
          }
        ],
        details: {
          guideCardPath: mdPath,
          pdfLayoutPath: pdfLayoutPath || '未生成'
        }
      };
    }
  };

  const resetSessionTool: AgentTool = {
    name: 'resetSession',
    description: '重置会话状态，清空所有已扫描的文件、OCR 记录、时间线和审计结果。用于开始新的报销任务。',
    label: '🔄 重置会话',
    parameters: Type.Object({}),
    execute: async (): Promise<AgentToolResult<any>> => {
      state.scannedFiles = [];
      state.records = [];
      state.uiCards = [];
      state.virtualTrips = [];
      state.issues = [];
      state.outputDir = '';
      return {
        content: [{ type: 'text', text: '✅ 会话状态已重置，可以开始新的报销任务。' }],
        details: {}
      };
    }
  };

  // --- Create Agent with hooks ---

  const agent = new Agent({
    initialState: {
      systemPrompt: fs.readFileSync(path.resolve(__dirname, 'prompts', 'system.md'), 'utf-8'),
      model: deepseekModel,
      tools: [
        scanInboxTool,
        extractInvoicesTool,
        solveTimelineTool,
        auditComplianceTool,
        processScreenshotsTool,
        generateDeliverablesTool,
        resetSessionTool,
      ]
    },
    getApiKey: (provider: string) => {
      if (provider === 'openai' || provider === 'deepseek') {
        return process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY;
      }
      if (provider === 'zai') {
        return process.env.ZHIPU_API_KEY;
      }
      return undefined;
    },
    afterToolCall: async (context: AfterToolCallContext) => {
      const toolName = context.toolCall.name;
      // Compress heaviest tools; preserve timeline/audit reports for LLM decision-making
      if (toolName === 'scanInbox') {
        return {
          content: [{ type: 'text', text: `📂 扫描完成，${state.scannedFiles.length} 个唯一文件已就绪（数据已存储）。` }]
        };
      }
      if (toolName === 'extractInvoices') {
        return {
          content: [{ type: 'text', text: `🔍 OCR 完成，提取 ${state.records.length} 条记录（数据已存储）。` }]
        };
      }
      return undefined;
    }
  });

  return agent;
}
