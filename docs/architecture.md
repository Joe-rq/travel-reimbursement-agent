# 差旅发票智能管家 — 系统架构文档

> **版本**: V1.0  
> **定位**: 完整系统架构总览、分层设计、数据流与工具调用链说明。

---

## 1. 架构总览图

<div style="width: 1200px; box-sizing: border-box; position: relative; background: #f0fafa; padding: 20px; border-radius: 8px; border: 1px solid #b2d8d8;">
  <style scoped>
    .arch-wrapper { display: flex; gap: 12px; }.arch-sidebar { width: 165px; flex-shrink: 0; }.arch-main { flex: 1; min-width: 0; }.arch-title { text-align: center; font-size: 22px; font-weight: bold; color: #134e4a; margin-bottom: 16px; }
    .arch-layer { margin: 8px 0; padding: 14px; border-radius: 8px; box-shadow: 0 2px 8px rgba(13, 148, 136, 0.08); }.arch-layer-title { font-size: 13px; font-weight: bold; margin-bottom: 10px; text-align: center; }
    .arch-grid { display: grid; gap: 8px; }.arch-grid-2 { grid-template-columns: repeat(2, 1fr); }.arch-grid-3 { grid-template-columns: repeat(3, 1fr); }.arch-grid-4 { grid-template-columns: repeat(4, 1fr); }.arch-grid-5 { grid-template-columns: repeat(5, 1fr); }.arch-grid-6 { grid-template-columns: repeat(6, 1fr); }
    .arch-box { border-radius: 6px; padding: 8px; text-align: center; font-size: 11px; font-weight: 600; line-height: 1.35; color: #134e4a; background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(94, 234, 212, 0.25); }.arch-box.highlight { background: linear-gradient(135deg, #ccfbf1 0%, #99f6e4 100%); border: 2px solid #14b8a6; }.arch-box.tech { font-size: 10px; color: #115e59; background: rgba(240, 253, 250, 0.8); }
    .arch-layer.external { background: linear-gradient(135deg, #f0fdfa 0%, #e6f7f4 100%); border: 2px dashed #94d8ce; }.arch-layer.external .arch-layer-title { color: #5eaa9e; }.arch-layer.user { background: linear-gradient(135deg, #ccfbf1 0%, #99f6e4 100%); border: 2px solid #14b8a6; }.arch-layer.user .arch-layer-title { color: #0f766e; }.arch-layer.application { background: linear-gradient(135deg, #cffafe 0%, #a5f3fc 100%); border: 2px solid #06b6d4; }.arch-layer.application .arch-layer-title { color: #0e7490; }.arch-layer.ai { background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%); border: 2px solid #3b82f6; }.arch-layer.ai .arch-layer-title { color: #1d4ed8; }.arch-layer.data { background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%); border: 2px solid #0284c7; }.arch-layer.data .arch-layer-title { color: #075985; }.arch-layer.infra { background: linear-gradient(135deg, #e0e7ff 0%, #c7d2fe 100%); border: 2px solid #6366f1; }.arch-layer.infra .arch-layer-title { color: #4338ca; }
    .arch-sidebar-panel { border-radius: 8px; padding: 10px; background: linear-gradient(135deg, #e6f7f4 0%, #d0f0ea 100%); border: 2px solid #5eead4; margin-bottom: 8px; box-shadow: 0 1px 3px rgba(13, 148, 136, 0.06); }.arch-sidebar-title { font-size: 12px; font-weight: bold; text-align: center; color: #134e4a; margin-bottom: 6px; }.arch-sidebar-item { font-size: 10px; text-align: center; color: #115e59; background: rgba(255, 255, 255, 0.85); padding: 5px; border-radius: 5px; margin: 3px 0; border: 1px solid rgba(94, 234, 212, 0.2); }.arch-sidebar-item.metric { background: #ccfbf1; border: 1px solid #14b8a6; color: #0f766e; font-weight: 600; }
    .arch-product-group { display: flex; gap: 10px; }
    .arch-product { flex: 1; border-radius: 8px; padding: 10px; background: rgba(255, 255, 255, 0.6); border: 1px dashed #0e7490; }
    .arch-product-title { font-size: 12px; font-weight: bold; color: #0e7490; margin-bottom: 8px; text-align: center; }
    .arch-subgroup { display: flex; gap: 8px; margin-top: 8px; }
    .arch-subgroup-box { flex: 1; border-radius: 6px; padding: 8px; background: rgba(255, 255, 255, 0.5); border: 1px solid rgba(0, 0, 0, 0.08); }
    .arch-subgroup-title { font-size: 10px; font-weight: bold; color: #374151; text-align: center; margin-bottom: 6px; }
  </style>
  <div class="arch-title">差旅发票智能管家 — 系统架构总览</div>
  <div class="arch-wrapper">
    <div class="arch-sidebar">
      <div class="arch-sidebar-panel"><div class="arch-sidebar-title">📋 输入源</div><div class="arch-sidebar-item">发票 PDF / 图片</div><div class="arch-sidebar-item">微信审批截图</div><div class="arch-sidebar-item">行程单 / 滴滴账单</div><div class="arch-sidebar-item">派遣单目录</div></div>
      <div class="arch-sidebar-panel"><div class="arch-sidebar-title">🎯 核心创新</div><div class="arch-sidebar-item metric">双向时间校准</div><div class="arch-sidebar-item metric">虚拟行程生成</div><div class="arch-sidebar-item metric">AI Vision 截图</div><div class="arch-sidebar-item metric">15条硬规审计</div></div>
      <div class="arch-sidebar-panel"><div class="arch-sidebar-title">📤 交付物</div><div class="arch-sidebar-item">填报指南 .md</div><div class="arch-sidebar-item">A4 拼接 PDF</div><div class="arch-sidebar-item">手签声明 PDF</div><div class="arch-sidebar-item">网约车 Excel</div></div>
    </div>
    <div class="arch-main">
      <div class="arch-layer user">
        <div class="arch-layer-title">👤 用户交互层 (User Interface Layer)</div>
        <div class="arch-grid arch-grid-3">
          <div class="arch-box">CLI 终端<br><small>tsx src/index.ts</small></div>
          <div class="arch-box highlight">React Web UI<br><small>Vite + Tailwind CSS</small></div>
          <div class="arch-box">HTTP API / SSE<br><small>src/server.ts :3000</small></div>
        </div>
      </div>
      <div class="arch-layer application">
        <div class="arch-layer-title">⚙️ 应用服务层 (Application Services)</div>
        <div class="arch-grid arch-grid-3">
          <div class="arch-box">HTTP Server<br><small>REST API + SSE Streaming</small></div>
          <div class="arch-box highlight">pi-agent-core<br><small>多轮对话 / 工具编排</small></div>
          <div class="arch-box">Session Store<br><small>JSON 状态持久化</small></div>
        </div>
      </div>
      <div class="arch-layer ai">
        <div class="arch-layer-title">🧠 智能逻辑层 (AI / Logic Layer)</div>
        <div class="arch-product-group">
          <div class="arch-product">
            <div class="arch-product-title">Agent 工具链 (6 Tools)</div>
            <div class="arch-grid arch-grid-2">
              <div class="arch-box">scanInbox<br><small>文件扫描 / MD5去重</small></div>
              <div class="arch-box">extractInvoices<br><small>OCR 提取 / PyBridge</small></div>
              <div class="arch-box">solveTimeline<br><small>双向校准 / 虚拟行程</small></div>
              <div class="arch-box">auditCompliance<br><small>15条硬规审计</small></div>
              <div class="arch-box">processScreenshots<br><small>AI Vision 截图识别</small></div>
              <div class="arch-box">generateDeliverables<br><small>产物生成 / PDF/Excel</small></div>
            </div>
          </div>
          <div class="arch-product">
            <div class="arch-product-title">核心算法模块</div>
            <div class="arch-grid arch-grid-2">
              <div class="arch-box">TimelineSolver<br><small>时间线校准引擎</small></div>
              <div class="arch-box">ComplianceAuditor<br><small>合规审计引擎</small></div>
              <div class="arch-box">InvoiceClassifier<br><small>票据分类器</small></div>
              <div class="arch-box">ErrorHandler<br><small>异常处理与降级</small></div>
            </div>
          </div>
        </div>
      </div>
      <div class="arch-layer data">
        <div class="arch-layer-title">📦 数据模型层 (Data Layer)</div>
        <div class="arch-grid arch-grid-5">
          <div class="arch-box tech">TripRecord<br><small>单条行程记录</small></div>
          <div class="arch-box tech">DispatchContext<br><small>派遣单上下文</small></div>
          <div class="arch-box tech">VirtualTrip<br><small>虚拟行程(金额0)</small></div>
          <div class="arch-box tech">SystemUIInputCard<br><small>系统UI映射卡片</small></div>
          <div class="arch-box tech">ReimbursementSummary<br><small>报销汇总数据</small></div>
        </div>
      </div>
      <div class="arch-layer infra">
        <div class="arch-layer-title">🔧 执行引擎层 (Execution Engine)</div>
        <div class="arch-subgroup">
          <div class="arch-subgroup-box">
            <div class="arch-subgroup-title">TypeScript 运行时</div>
            <div class="arch-grid arch-grid-2">
              <div class="arch-box tech">Node.js ≥20</div>
              <div class="arch-box tech">tsx (dev)</div>
              <div class="arch-box tech">TypeScript 5.7</div>
              <div class="arch-box tech">Vitest (测试)</div>
            </div>
          </div>
          <div class="arch-subgroup-box">
            <div class="arch-subgroup-title">Python 引擎 (.venv)</div>
            <div class="arch-grid arch-grid-2">
              <div class="arch-box tech">PyMuPDF (fitz)</div>
              <div class="arch-box tech">reportlab</div>
              <div class="arch-box tech">openpyxl</div>
              <div class="arch-box tech">Pillow</div>
            </div>
          </div>
        </div>
      </div>
      <div class="arch-layer external">
        <div class="arch-layer-title">☁️ 外部服务层 (External Services)</div>
        <div class="arch-grid arch-grid-4">
          <div class="arch-box tech">DeepSeek V4 Flash<br><small>Agent 推理 (OpenAI兼容)</small></div>
          <div class="arch-box tech">ZhipuAI GLM-4.6V<br><small>AI Vision / OCR</small></div>
          <div class="arch-box tech">企业报销系统<br><small>人肉填报目标系统</small></div>
          <div class="arch-box tech">文件系统<br><small>Inbox / 派遣目录</small></div>
        </div>
      </div>
    </div>
    <div class="arch-sidebar">
      <div class="arch-sidebar-panel"><div class="arch-sidebar-title">🔒 合规审计</div><div class="arch-sidebar-item">机票保险核减</div><div class="arch-sidebar-item">酒店天数交叉对账</div><div class="arch-sidebar-item">一等座降级处理</div><div class="arch-sidebar-item">市内车费全额保留</div></div>
      <div class="arch-sidebar-panel"><div class="arch-sidebar-title">⚡ 关键规则</div><div class="arch-sidebar-item metric">口头时间 ≠ 标准</div><div class="arch-sidebar-item metric">票面时间覆盖</div><div class="arch-sidebar-item metric">连转派遣闭环</div><div class="arch-sidebar-item metric">换乘 10h 限制</div></div>
      <div class="arch-sidebar-panel"><div class="arch-sidebar-title">🛠️ 跨进程桥接</div><div class="arch-sidebar-item">child_process.exec</div><div class="arch-sidebar-item">PYTHON_PATH</div><div class="arch-sidebar-item">INVOICE_PROCESSOR_SRC</div><div class="arch-sidebar-item">.env 自动合并</div></div>
    </div>
  </div>
</div>

---

## 2. 数据流与工具调用链

> 智能体遵循严格的 **6 步顺序工作流**，每一步对应一个 Agent Tool，状态在 Session 中持续累积。

<div style="width: 1200px; box-sizing: border-box; position: relative; background: #fafbfc; padding: 20px; border-radius: 6px; border: 1px solid #e5e7eb;">
  <style scoped>
    .arch-title { text-align: center; font-size: 20px; font-weight: 600; color: #1f2937; margin-bottom: 16px; }
    .arch-pipeline { display: flex; gap: 0; align-items: stretch; }
    .arch-stage { flex: 1; padding: 14px; border: 1px solid #ccc; border-radius: 4px; background: #fafafa; display: flex; flex-direction: column; }
    .arch-stage-title { font-size: 12px; font-weight: 600; color: #555; text-align: center; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 10px; }
    .arch-arrow { display: flex; align-items: center; justify-content: center; width: 36px; flex-shrink: 0; font-size: 20px; color: #999; }
    .arch-box { border-radius: 3px; padding: 8px; text-align: center; font-size: 11px; font-weight: 500; line-height: 1.35; color: #333; background: #fff; border: 1px solid #ddd; margin: 3px 0; }.arch-box.highlight { border: 2px solid #999; font-weight: 600; }.arch-box.tech { font-size: 10px; color: #666; }
    .arch-stage:nth-child(1) { background: #f0f9ff; border-color: #bae6fd; }
    .arch-stage:nth-child(3) { background: #fffbeb; border-color: #fde68a; }
    .arch-stage:nth-child(5) { background: #f0fdf4; border-color: #bbf7d0; }
    .arch-stage:nth-child(7) { background: #fdf2f8; border-color: #fbcfe8; }
    .arch-stage:nth-child(9) { background: #fef3c7; border-color: #fcd34d; }
    .arch-stage:nth-child(11) { background: #e0e7ff; border-color: #c7d2fe; }
  </style>
  <div class="arch-title">六步闭环工作流 — 数据流与工具调用链</div>
  <div class="arch-pipeline">
    <div class="arch-stage">
      <div class="arch-stage-title">① 扫描收件箱</div>
      <div class="arch-box highlight">scanInbox</div>
      <div class="arch-box">FileScanner</div>
      <div class="arch-box tech">MD5 去重</div>
      <div class="arch-box tech">日期错位检测</div>
      <div class="arch-box tech">派遣目录匹配</div>
    </div>
    <div class="arch-arrow">→</div>
    <div class="arch-stage">
      <div class="arch-stage-title">② 票据提取</div>
      <div class="arch-box highlight">extractInvoices</div>
      <div class="arch-box">PyBridge</div>
      <div class="arch-box tech">ai_extractor.py</div>
      <div class="arch-box tech">OCR / PDF 解析</div>
      <div class="arch-box tech">行程记录提取</div>
    </div>
    <div class="arch-arrow">→</div>
    <div class="arch-stage">
      <div class="arch-stage-title">③ 时间线校准</div>
      <div class="arch-box highlight">solveTimeline</div>
      <div class="arch-box">TimelineSolver</div>
      <div class="arch-box tech">口头 ↔ 票面 双向校准</div>
      <div class="arch-box tech">连转虚拟行程分裂</div>
      <div class="arch-box tech">SystemUIInputCard[]</div>
    </div>
    <div class="arch-arrow">→</div>
    <div class="arch-stage">
      <div class="arch-stage-title">④ 合规审计</div>
      <div class="arch-box highlight">auditCompliance</div>
      <div class="arch-box">ComplianceAuditor</div>
      <div class="arch-box tech">15 条企业硬规</div>
      <div class="arch-box tech">一等座降级</div>
      <div class="arch-box tech">住宿天数交叉</div>
    </div>
    <div class="arch-arrow">→</div>
    <div class="arch-stage">
      <div class="arch-stage-title">⑤ 截图处理</div>
      <div class="arch-box highlight">processScreenshots</div>
      <div class="arch-box">AiVisionScanner</div>
      <div class="arch-box tech">GLM-4.6V Flash</div>
      <div class="arch-box tech">审批语义识别</div>
      <div class="arch-box tech">智能重命名归档</div>
    </div>
    <div class="arch-arrow">→</div>
    <div class="arch-stage">
      <div class="arch-stage-title">⑥ 产物生成</div>
      <div class="arch-box highlight">generateDeliverables</div>
      <div class="arch-box">DocGenerator + PyBridge</div>
      <div class="arch-box tech">填报指南 .md</div>
      <div class="arch-box tech">A4 拼接 PDF</div>
      <div class="arch-box tech">网约车 Excel</div>
    </div>
  </div>
</div>

---

## 3. 跨进程架构

<div style="width: 1200px; box-sizing: border-box; position: relative; background: #f8fafc; padding: 20px; border-radius: 8px; border: 1px solid #cbd5e1;">
  <style scoped>
    .arch-title { text-align: center; font-size: 20px; font-weight: 600; color: #1e293b; margin-bottom: 16px; }
    .arch-env { padding: 16px; border: 2px solid #94a3b8; border-radius: 8px; background: #f1f5f9; margin-bottom: 10px; }
    .arch-env-title { font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 12px; padding: 4px 12px; display: inline-block; border: 1px solid #cbd5e1; border-radius: 4px; background: #e2e8f0; }
    .arch-zone-row { display: flex; gap: 12px; }
    .arch-zone { flex: 1; padding: 12px; border: 1px dashed #94a3b8; border-radius: 6px; background: #f8fafc; }
    .arch-zone-title { font-size: 11px; font-weight: 600; color: #475569; text-align: center; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.3px; }
    .arch-grid { display: grid; gap: 6px; }.arch-grid-2 { grid-template-columns: repeat(2, 1fr); }.arch-grid-3 { grid-template-columns: repeat(3, 1fr); }.arch-grid-4 { grid-template-columns: repeat(4, 1fr); }
    .arch-box { border-radius: 4px; padding: 8px; text-align: center; font-size: 11px; font-weight: 500; line-height: 1.35; color: #334155; background: #fff; border: 1px solid #cbd5e1; }.arch-box.highlight { background: #dbeafe; border: 2px solid #3b82f6; font-weight: 600; }
    .arch-conn { display: flex; justify-content: center; align-items: center; font-size: 20px; color: #94a3b8; padding: 8px 0; }
  </style>
  <div class="arch-title">跨进程架构 — TS Agent ↔ Python 引擎</div>
  <div class="arch-env">
    <div class="arch-env-title">TypeScript Agent (Node.js)</div>
    <div class="arch-zone-row">
      <div class="arch-zone" style="flex: 3;">
        <div class="arch-zone-title">pi-agent-core (多轮对话 / 工具编排 / 状态管理)</div>
        <div class="arch-grid arch-grid-3">
          <div class="arch-box">scanInbox<br><small>文件扫描</small></div>
          <div class="arch-box">extractInvoices<br><small>OCR 提取</small></div>
          <div class="arch-box">solveTimeline<br><small>时间线校准</small></div>
          <div class="arch-box">auditCompliance<br><small>合规审计</small></div>
          <div class="arch-box">processScreenshots<br><small>截图处理</small></div>
          <div class="arch-box highlight">generateDeliverables<br><small>产物生成</small></div>
        </div>
      </div>
    </div>
    <div class="arch-conn">↓ child_process.exec</div>
    <div class="arch-zone-row">
      <div class="arch-zone" style="flex: 1; background: #fef3c7; border-color: #f59e0b;">
        <div class="arch-zone-title" style="color: #92400e;">PyBridge (TS)</div>
        <div class="arch-box" style="background: #fffbeb;">序列化参数 → 调用 Python<br><small>解析 stdout JSON 返回</small></div>
      </div>
    </div>
  </div>
  <div class="arch-conn">↓</div>
  <div class="arch-env">
    <div class="arch-env-title">Python 引擎 (.venv)</div>
    <div class="arch-zone-row">
      <div class="arch-zone">
        <div class="arch-zone-title">ai_extractor.py</div>
        <div class="arch-box">OCR / PDF 解析</div>
      </div>
      <div class="arch-zone">
        <div class="arch-zone-title">export.py</div>
        <div class="arch-box">PDF / Excel 生成</div>
      </div>
      <div class="arch-zone">
        <div class="arch-zone-title">utils.py</div>
        <div class="arch-box">PDF 转换 / 审计日志</div>
      </div>
      <div class="arch-zone">
        <div class="arch-zone-title">models.py</div>
        <div class="arch-box">数据模型</div>
      </div>
    </div>
  </div>
</div>

### 桥接原理

- **调用方式**: `child_process.exec` 或 `spawn` 调起 Python 虚拟环境中的脚本。
- **路径配置**: 通过环境变量 `PYTHON_PATH` 和 `INVOICE_PROCESSOR_SRC` 定位 Python 解释器和脚本目录，默认回退到 `engines/invoice-processor/`。
- **数据交换**: TS 侧将参数序列化为 JSON 字符串通过命令行传递，Python 侧执行后将结果以 JSON 格式输出到 `stdout`，TS 侧解析返回。
- **环境合并**: `.env` 会自动合并 `invoice-processor` 目录下的 `.env` 配置。

---

## 4. 前端架构

<div style="width: 1200px; box-sizing: border-box; position: relative; background: #f0fdfa; padding: 20px; border-radius: 8px; border: 1px solid #99f6e4;">
  <style scoped>
    .arch-title { text-align: center; font-size: 20px; font-weight: 600; color: #134e4a; margin-bottom: 16px; }
    .arch-env { padding: 16px; border: 2px solid #5eead4; border-radius: 8px; background: #f0fdfa; margin-bottom: 10px; }
    .arch-env-title { font-size: 13px; font-weight: 600; color: #0f766e; margin-bottom: 12px; padding: 4px 12px; display: inline-block; border: 1px solid #5eead4; border-radius: 4px; background: #ccfbf1; }
    .arch-zone-row { display: flex; gap: 12px; }
    .arch-zone { flex: 1; padding: 12px; border: 1px dashed #2dd4bf; border-radius: 6px; background: #f0fdfa; }
    .arch-zone-title { font-size: 11px; font-weight: 600; color: #0f766e; text-align: center; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.3px; }
    .arch-grid { display: grid; gap: 6px; }.arch-grid-3 { grid-template-columns: repeat(3, 1fr); }
    .arch-box { border-radius: 4px; padding: 8px; text-align: center; font-size: 11px; font-weight: 500; line-height: 1.35; color: #134e4a; background: #fff; border: 1px solid #99f6e4; }.arch-box.highlight { background: #ccfbf1; border: 2px solid #14b8a6; font-weight: 600; }
    .arch-conn { display: flex; justify-content: center; align-items: center; font-size: 20px; color: #2dd4bf; padding: 8px 0; }
  </style>
  <div class="arch-title">前端架构 — React Web UI</div>
  <div class="arch-env">
    <div class="arch-env-title">React Web UI (frontend/)</div>
    <div class="arch-zone-row">
      <div class="arch-zone" style="flex: 3;">
        <div class="arch-zone-title">Vite + Tailwind CSS + React 18</div>
        <div class="arch-grid arch-grid-3">
          <div class="arch-box highlight">Chat Panel<br><small>对话流</small></div>
          <div class="arch-box">Sidebar<br><small>会话列表</small></div>
          <div class="arch-box">ToolCards<br><small>工具结果</small></div>
        </div>
        <div style="margin-top: 8px; text-align: center; font-size: 10px; color: #5eead4;">react-markdown + remark-gfm (Markdown 渲染)</div>
      </div>
    </div>
    <div class="arch-conn">↓ HTTP API / SSE (Server-Sent Events)</div>
    <div class="arch-zone-row">
      <div class="arch-zone" style="flex: 1; background: #e0f2fe; border-color: #38bdf8;">
        <div class="arch-zone-title" style="color: #0369a1;">src/server.ts (Node)</div>
        <div class="arch-box" style="background: #f0f9ff;">/api/upload &nbsp; /api/chat/*</div>
      </div>
    </div>
  </div>
</div>

### 前端技术栈

| 技术 | 用途 |
|------|------|
| React 18 | UI 框架 |
| Vite | 构建工具 |
| Tailwind CSS | 样式系统 |
| react-markdown + remark-gfm | Markdown 渲染 |
| SSE | 服务端实时推送 |

---

## 5. LLM 配置与模型分工

| 模型 | 提供商 | 用途 | 配置来源 |
|------|--------|------|----------|
| **DeepSeek V4 Flash** | DeepSeek (OpenAI 兼容) | Agent 主推理、多轮对话、工具决策 | `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` |
| **GLM-4.6V Flash** | ZhipuAI | AI Vision 多模态识别、微信截图 OCR | `ZHIPU_API_KEY` |

---

## 6. 项目目录结构

```
reimbursement-agent/
├── docs/                           # 文档目录
│   ├── prd.md                      # 产品需求文档
│   ├── implementation_plan.md      # 实施方案
│   └── architecture.md             # 系统架构文档 (本文件)
├── engines/
│   └── invoice-processor/          # Python 执行引擎
│       ├── .venv/                  # Python 虚拟环境
│       └── src/                    # Python 源码
│           ├── classification/     # 票据分类
│           ├── extraction/         # OCR / 城市 / 行程提取
│           ├── export/             # Excel + PDF 生成
│           ├── models/             # Python 数据模型
│           ├── validation/         # 数据校验
│           └── utils/              # PDF 转换 / 审计日志
├── frontend/                       # React Web UI
│   ├── src/                        # React 源码
│   ├── dist/                       # 构建产物
│   └── package.json
├── src/                            # TypeScript 后端
│   ├── models/
│   │   └── travel.ts               # 共享数据结构
│   ├── prompts/
│   │   └── system.md               # Agent 系统提示词
│   ├── tools/                      # 6 个 Agent 工具
│   │   ├── fileScanner.ts          # 扫描收件箱
│   │   ├── pyBridge.ts             # Python 桥接
│   │   ├── timelineSolver.ts       # 时间线校准
│   │   ├── complianceAuditor.ts    # 合规审计
│   │   ├── docGenerator.ts         # 产物生成
│   │   └── aiVisionScanner.ts      # AI Vision 截图
│   ├── agent.ts                    # Agent 初始化
│   ├── index.ts                    # CLI 入口
│   ├── server.ts                   # HTTP API 服务器
│   └── session-store.ts            # 会话持久化
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .env / .env.example
└── README.md / CLAUDE.md
```

---

## 7. 关键业务规则速查

| 规则 | 说明 |
|------|------|
| **双向校准** | 口头时间仅作初始值，票面真实出发时间覆盖校准 |
| **虚拟行程** | 连转派遣自动插入金额为 0 的虚拟往返行程以满足系统闭环校验 |
| **市内交通** | 不执行 60/20 限额扣减，全额保留并生成 Excel 导入表 |
| **一等座降级** | 自动按二等座金额填报，差额由个人承担，生成签字声明 |
| **换乘判定** | 到达地既非派遣地也非工作地时强制选"是"，衔接时间限 10 小时内 |
| **住宿天数** | 发票天数 == 住宿说明天数 == 实际住宿天数，三方交叉对账 |
| **截图归档** | AI Vision 识别主管"同意"语义后，自动按规则重命名并归档 |

---

## 8. 入口点与开发命令

| 命令 | 说明 |
|------|------|
| `npm run dev` | 交互式 CLI 开发模式 (`tsx src/index.ts`) |
| `npm run server` | 启动 HTTP API 服务器 (`tsx src/server.ts`) |
| `npm run build` | 编译 TypeScript 到 `dist/` |
| `npm run check` | 类型检查 (`tsc --noEmit`) |
| `npm run test` | 运行 Vitest 测试 |

---

*文档生成时间: 2026-05-26*  
*基于 markdown-viewer architecture skill (Ocean Teal + Pipeline layouts)*
