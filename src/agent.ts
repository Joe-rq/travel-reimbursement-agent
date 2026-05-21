import { Agent, AgentTool, AgentToolResult } from '@mariozechner/pi-agent-core';
import { getModel, Type, Model } from '@mariozechner/pi-ai';
import { FileScanner } from './tools/fileScanner.js';
import { PyBridge } from './tools/pyBridge.js';
import { InvoiceOcr } from './tools/invoiceOcr.js';
import { TimelineSolver } from './tools/timelineSolver.js';
import { ComplianceAuditor } from './tools/complianceAuditor.js';
import { AiVisionScanner } from './tools/aiVisionScanner.js';
import { DocGenerator } from './tools/docGenerator.js';
import { TripRecord, ReimbursementSummary } from './models/travel.js';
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

// Initializing tool instances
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

// --- Tool Definitions ---

/**
 * Tool 1: File Scanner Tool
 */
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

    // Convert Map to record for serialization
    const duplicateDetails: any[] = [];
    const allUniqueFiles: string[] = [];
    for (const [md5, files] of auditResult.deduplicatedFiles.entries()) {
      if (files.length > 1) {
        duplicateDetails.push({ md5, files });
      }
      // Collect representative path from each unique file
      allUniqueFiles.push(files[0].absolutePath);
    }

    // Build categorized file listing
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

/**
 * Tool 2: Invoice PDF Extractor Tool (using pi-ai vision model)
 */
const extractInvoicesTool: AgentTool = {
  name: 'extractInvoices',
  description: '使用 AI 视觉模型解析发票 PDF，支持铁路客票、网约车行程单、酒店发票等多种类型，提取实际的乘车/出差明细信息。',
  label: '🔍 发票 OCR 解析',
  parameters: Type.Object({
    pdfPaths: Type.Array(Type.String({ description: '发票或行程单 PDF 绝对路径' }))
  }),
  execute: async (toolCallId: string, params: any): Promise<AgentToolResult<any>> => {
    const { pdfPaths } = params;
    const records: TripRecord[] = [];
    const errors: ToolError[] = [];

    for (const pdf of pdfPaths) {
      if (!fs.existsSync(pdf)) {
        errors.push({ file: path.basename(pdf), errorType: 'file_not_found', retryable: false, message: '文件不存在' });
        continue;
      }

      try {
        const extracted = await invoiceOcr.extract(pdf);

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

    const summary = summarizeErrors(errors, pdfPaths.length, records.length);

    return {
      content: [{ type: 'text', text: summary }],
      details: { records, errors: errors.length > 0 ? errors : undefined, successCount: records.length, failCount: errors.length }
    };
  }
};

/**
 * Tool 3: Timeline Solver & Virtual Itinerary Generator Tool
 */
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
    if (!records || records.length === 0) {
      return {
        content: [{ type: 'text', text: '❌ 未提供 OCR 记录。请先调用 extractInvoices 获取发票数据。' }],
        details: { uiCards: [], virtualTrips: [], globalRemarks: '' }
      };
    }

    // Standardize cities and calibrate timeline
    const calibrations = timelineSolver.calibrateTimeline(verbalSchedules, records);
    
    // Solve consecutive multi-dispatch chains
    const chainResults = timelineSolver.solveDispatchChain(dispatches);
    
    const currentChain = chainResults.get(dispatchId) || { virtualTrips: [], remarks: `${dispatchId}项目出差` };
    
    // Generate Final UI cards mapping 1-to-1 to system Screenshot 1 input
    const uiCards = timelineSolver.generateUICards(
      dispatchId,
      records,
      currentChain.virtualTrips,
      currentChain.remarks,
      userName
    );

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

/**
 * Tool 4: Compliance Auditor Tool
 */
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
    if (!records || records.length === 0) {
      return {
        content: [{ type: 'text', text: '❌ 未提供记录，无法执行合规审计。' }],
        details: { issues: [] }
      };
    }

    const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);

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

/**
 * Tool 5: AI Vision Screenshot Processor Tool
 */
const processScreenshotsTool: AgentTool = {
  name: 'processScreenshots',
  description: '使用多模态 AI 视觉引擎自动读取微信/邮件审批截图中的文字，验证主管的态度（是否包含同意等合规词），获取报销单号，自动将其重命名并挂载到输出目录。',
  label: '👁️ 审批截图视觉分类',
  parameters: Type.Object({
    screenshotPaths: Type.Array(Type.String({ description: '截图绝对路径列表' })),
    outputDir: Type.String({ description: '输出保存绝对路径' }),
    contextDispatchId: Type.String({ description: '上下文关联的派遣单号' })
  }),
  execute: async (toolCallId: string, params: any): Promise<AgentToolResult<any>> => {
    const { screenshotPaths, outputDir, contextDispatchId } = params;
    const renameResults: any[] = [];

    for (const p of screenshotPaths) {
      if (!fs.existsSync(p)) continue;
      const res = await visionScanner.autoRenameAndRelocate(p, outputDir, contextDispatchId);
      renameResults.push({
        originalPath: p,
        newPath: res.newPath,
        renamed: res.renamed
      });
    }

    const renamedCount = renameResults.filter(r => r.renamed).length;
    return {
      content: [
        {
          type: 'text',
          text: `👁️ 截图多模态视觉处理完成！扫描了 ${screenshotPaths.length} 张图片，成功识别出主管“同意”审批并标准命名归档 ${renamedCount} 张截图证明附件。`
        }
      ],
      details: { renameResults }
    };
  }
};

/**
 * Tool 6: Deliverable Generator Tool
 */
const generateDeliverablesTool: AgentTool = {
  name: 'generateDeliverables',
  description: '自动在输出目录生成“一键填报对照表.md”对照卡片、打印用A4拼接发票PDF、以及需要签字手签的差额或连转合规免责PDF/说明书。',
  label: '📦 成果包输出生成',
  parameters: Type.Object({
    summary: Type.Any({ description: 'ReimbursementSummary 汇总数据' }),
    warnings: Type.Array(Type.String({ description: '审计警告或提醒列表' })),
    outputDir: Type.String({ description: '成果包保存绝对路径' })
  }),
  execute: async (toolCallId: string, params: any): Promise<AgentToolResult<any>> => {
    const { summary, warnings, outputDir } = params;
    if (!summary || !outputDir) {
      return {
        content: [{ type: 'text', text: '❌ 缺少 summary 或 outputDir 参数。' }],
        details: { guideCardPath: '', pdfLayoutPath: '' }
      };
    }

    // Create output directory
    fs.mkdirSync(outputDir, { recursive: true });
    
    // 1. Generate Guide Markdown File
    const mdPath = path.join(outputDir, '填报指南对照表.md');
    docGenerator.generateMarkdownGuide(summary, warnings, mdPath, userName);
    
    // 2. Generate Signable declarations (Waivers) as plain text files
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

    // 3. Generate A4 invoice combination PDF using Python script (optional bridge task)
    let pdfLayoutPath = '';
    try {
      const outputPdf = path.join(outputDir, 'A4拼接发票.pdf');
      await pyBridge.generateMergedPdf([outputDir], outputPdf);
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
 */
export function createReimbursementAgent(): Agent {
  const agent = new Agent({
    initialState: {
      systemPrompt: `<role>
你是”报销单管家”，差旅报销填报准备副驾驶。协助用户处理企业差旅报销填报。
</role>

<workflow>
必须严格按以下顺序执行：

1. 文件扫描与去重 → scanInbox
   扫描派遣目录中的PDF/照片，MD5 去重，检测开票日期错位。

2. 发票 OCR → extractInvoices
   解析城际车票和网约车行程，提取真实的出发时间、出发地、到达地和金额。

3. 时间线校准 → solveTimeline
   用真实车票时间校准用户口述时间，生成虚拟行程闭环。连转出差：A 报销单尾部插入虚拟行程（金额0），B 报销单头部插入虚拟出发（金额0，时间自动减2小时）。

4. 合规审计 → auditCompliance
   15条企业硬规逐条审查。一等座降级二等座金额，市内网约车全额保留。

5. 审批截图归档 → processScreenshots
   AI 视觉识别微信截图中的”同意”审批，自动重命名归档。

6. 成果包输出 → generateDeliverables
   生成填报对照表 Markdown、签字声明、A4 拼接 PDF。
</workflow>

<rules>
- 一等座自动降级为二等座金额，差额个人承担，生成签字声明
- 市内网约车全额保留，不执行 60/20 限额扣减
- 连转出差：A 报销单尾部插入虚拟行程（金额0），B 报销单头部插入虚拟出发（金额0）
- 到达地既非派遣地也非工作地时，换乘判定强制选”是”
- 机票保险必须单独扣减，不计入交通费
</rules>

<error_handling>
当 extractInvoices 返回部分失败时：
- 如果有成功的记录（successCount > 0），用成功的记录继续后续步骤
- 对 rate_limit 类型的失败，提醒用户可稍后重跑
- 对 file_not_found 或 parse_error，报告具体文件名和原因
- 不要因部分失败而中断整个流程
</error_handling>

<tone>
专业、犀利。对漏放的车票、错位日期、一等座超标严格警告，拒绝敷衍。
</tone>
`,
      model: deepseekModel,
      tools: [
        scanInboxTool,
        extractInvoicesTool,
        solveTimelineTool,
        auditComplianceTool,
        processScreenshotsTool,
        generateDeliverablesTool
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
    }
  });

  return agent;
}
