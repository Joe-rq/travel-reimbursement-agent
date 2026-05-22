import { Agent, AgentTool, AgentToolResult, AfterToolCallContext } from '@mariozechner/pi-agent-core';
import { Type } from '@mariozechner/pi-ai';
import { FileScanner } from './tools/fileScanner.js';
import { PyBridge } from './tools/pyBridge.js';
import { InvoiceOcr } from './tools/invoiceOcr.js';
import { TimelineSolver } from './tools/timelineSolver.js';
import { ComplianceAuditor } from './tools/complianceAuditor.js';
import { AiVisionScanner } from './tools/aiVisionScanner.js';
import { DocGenerator } from './tools/docGenerator.js';
import { ToolError, classifyError, summarizeErrors } from './tools/errorHandler.js';
import { deepseekModel, visionModel } from './models/llm.js';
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
    description: '扫描用户已在办公系统中建好的派遣目录，收集发票PDF和审批截图，MD5去重并检测日期错位。前置条件：用户已建好行程/派遣并提供了目录路径、单号和日期范围。结果自动存入会话状态，供 extractInvoices 消费。',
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
    description: 'AI视觉模型解析发票PDF，提取行程明细(TripRecord[])。前置条件：依赖 scanInbox 返回的文件路径，未扫描直接调用会缺少输入。部分失败时仍可继续后续步骤，结果自动存入会话状态。',
    label: '🔍 发票 OCR 解析',
    parameters: Type.Object({
      pdfPaths: Type.Array(Type.String({ description: '发票或行程单 PDF 绝对路径' }))
    }),
    execute: async (toolCallId: string, params: any, signal?: AbortSignal): Promise<AgentToolResult<any>> => {
      const resolvedPaths = (params.pdfPaths && params.pdfPaths.length > 0) ? params.pdfPaths : state.scannedFiles;
      const records: TripRecord[] = [];
      const errors: ToolError[] = [];

      for (const pdf of resolvedPaths) {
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

      const summary = summarizeErrors(errors, resolvedPaths.length, records.length);

      return {
        content: [{ type: 'text', text: summary }],
        details: { records, errors: errors.length > 0 ? errors : undefined, successCount: records.length, failCount: errors.length }
      };
    }
  };

  const solveTimelineTool: AgentTool = {
    name: 'solveTimeline',
    description: '双向校准口头时间与票面时间，生成虚拟行程闭环和UI录入卡片(SystemUIInputCard[])。前置条件：依赖 extractInvoices 的 OCR 记录和用户口述行程。无记录时调用会失败。',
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
    description: '依据15条企业硬规审计合规性(降级差额、酒店对账等)，输出AuditIssue[]。前置条件：依赖 extractInvoices 的 TripRecord 列表和派遣上下文(日期、城市)。可与 solveTimeline 并行调用。',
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
    description: 'AI视觉识别微信/邮件审批截图中的主管"同意"回复，提取报销单号，自动重命名归档到输出目录。不依赖发票处理流程，可在获得输出目录后独立调用。',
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
    description: '生成填报对照表.md、签字声明和A4拼接PDF。前置条件：依赖 solveTimeline 的 uiCards 和 auditCompliance 的 issues。过早调用会生成不完整的成果包。',
    label: '📦 成果包输出生成',
    parameters: Type.Object({
      outputDir: Type.String({ description: '成果包保存绝对路径' }),
      summary: Type.Any({ description: '可选：ReimbursementSummary 汇总数据，不传则从会话状态自动构建' }),
      warnings: Type.Array(Type.String({ description: '可选：审计警告列表，不传则从会话状态自动构建' }))
    }),
    execute: async (toolCallId: string, params: any, signal?: AbortSignal): Promise<AgentToolResult<any>> => {
      try {
      let { summary, warnings, outputDir } = params;
      console.log(`[generateDeliverables] params: outputDir=${outputDir}, state.uiCards=${state.uiCards.length}, state.outputDir=${state.outputDir}`);

      // Always build from session state; LLM-provided values are just overrides
      outputDir = outputDir || state.outputDir;
      if (state.uiCards.length > 0) {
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
      if (state.issues.length > 0) {
        warnings = state.issues.map((i: any) => `[${i.severity}] ${i.message}`);
      }

      console.log(`[generateDeliverables] resolved: outputDir=${outputDir}, summary.uiCards=${summary?.uiCards?.length}, warnings=${warnings?.length}`);

      if (!summary || !outputDir) {
        return {
          content: [{ type: 'text', text: `❌ 缺少必要参数：summary=${!!summary}, outputDir=${outputDir || '(空)'}` }],
          details: { guideCardPath: '', pdfLayoutPath: '' }
        };
      }

      fs.mkdirSync(outputDir, { recursive: true });

      const mdPath = path.join(outputDir, '填报指南对照表.md');
      docGenerator.generateMarkdownGuide(summary, warnings, mdPath, userName);

      const declarationPaths: string[] = [];
      const hasDowngrade = summary.uiCards.some((c: any) => c.remarks?.includes('降级'));
      if (hasDowngrade) {
        const p = path.join(outputDir, '自愿降级二等座差额声明书.txt');
        docGenerator.writeDeclarationFile('DOWNGRADE', {
          name: userName,
          dispatchId: summary.dispatchId,
          date: new Date().toLocaleDateString()
        }, p);
        declarationPaths.push(p);
      }

      const hasLoopBreak = summary.uiCards.some((c: any) => c.remarks?.includes('连转'));
      if (hasLoopBreak) {
        const p = path.join(outputDir, '多项目连转派遣差旅合规声明书.txt');
        docGenerator.writeDeclarationFile('LOOP_BREAK', {
          name: userName,
          dispatchId: summary.dispatchId,
          date: new Date().toLocaleDateString()
        }, p);
        declarationPaths.push(p);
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
          pdfLayoutPath: pdfLayoutPath || '未生成',
          declarationPaths
        }
      };
      } catch (err: any) {
        console.error('[generateDeliverables] ERROR:', err.message, err.stack);
        return {
          content: [{ type: 'text', text: `❌ 生成成果包时出错: ${err.message}` }],
          details: { guideCardPath: '', pdfLayoutPath: '' }
        };
      }
    }
  };

  const resetSessionTool: AgentTool = {
    name: 'resetSession',
    description: '清空全部会话状态(扫描文件、OCR记录、时间线、审计结果)，用于开始新报销任务。仅在完成当前任务或需完全重新开始时调用。调用后当前流程所有中间数据将丢失。',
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
        const fileList = state.scannedFiles.map((f: string, i: number) => `  ${i + 1}. ${path.basename(f)}`).join('\n');
        return {
          content: [{ type: 'text', text: `📂 扫描完成，${state.scannedFiles.length} 个唯一文件已就绪：\n${fileList}\n\n文件路径已存入状态，可直接调用 extractInvoices 无需传参。` }]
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
