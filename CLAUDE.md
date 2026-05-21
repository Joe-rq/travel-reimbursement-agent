# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

差旅发票智能管家 — 基于 `pi-mono` (TS Agent Core) 驱动的报销填报准备副驾驶。用户口述行程 + 丢入发票文件，Agent 自动完成 OCR 提取、时间线校准、合规审计、虚拟行程分裂，生成一键填报对照卡片。

## 开发命令

```bash
npm run dev        # 交互式 CLI 开发模式 (tsx src/index.ts)
npm run build      # 编译 TypeScript 到 dist/
npm run check      # 类型检查 (tsc --noEmit)
```

无测试框架配置。

## 前置依赖

- **Node.js >= 20**
- **@mariozechner/pi-agent-core** 和 **@mariozechner/pi-ai** 从 npm 安装（`^0.73.1`）
- **Python >= 3.10** — 首次使用需在 `engines/invoice-processor/` 执行 `uv sync` 创建 `.venv`
- **.env** 需配置 `DEEPSEEK_API_KEY`（Agent LLM）和 `ZHIPU_API_KEY`（AI Vision 截图识别）。可选配置 `PYTHON_PATH`/`INVOICE_PROCESSOR_SRC` 覆盖默认路径，`USER_NAME` 设置报销人姓名

## 架构

```
src/index.ts          → CLI 入口，readline 循环，订阅 Agent 事件流
src/agent.ts          → Agent 核心：初始化 pi-agent-core，注册 6 个 Tools，定义系统提示词
src/models/travel.ts  → 共享数据结构：TripRecord / DispatchContext / VirtualTrip / SystemUIInputCard / ReimbursementSummary
src/tools/            → 6 个注入 Agent 的工具（均为 class + AgentTool 适配器）
```

### 工具调用链（按典型执行顺序）

1. **scanInbox** → FileScanner：MD5 去重 + 文件名解析 + 日期错位检测
2. **extractInvoices** → PyBridge：child_process 调用 Python `ai_extractor.py` 做 OCR
3. **solveTimeline** → TimelineSolver：口头时间与票面时间双向校准 + 连转虚拟行程分裂 + 生成 SystemUIInputCard[]
4. **auditCompliance** → ComplianceAuditor：15 条企业报销硬规逐条审计
5. **processScreenshots** → AiVisionScanner：调用智谱 GLM 多模态 API 识别微信审批截图
6. **generateDeliverables** → DocGenerator：输出填报对照表 .md + 手签声明 + A4 拼接 PDF（通过 PyBridge）

### 跨进程架构

TS Agent 通过 `child_process.exec` 调用 Python 虚拟环境中的脚本。路径通过 `PYTHON_PATH` 和 `INVOICE_PROCESSOR_SRC` 环境变量配置，默认回退到 `engines/invoice-processor/`。.env 也会自动合并 invoice-processor 的 `.env`。

### LLM 配置

Agent 当前使用 DeepSeek V4 Flash（OpenAI 兼容接口），通过 `deepseekModel` 对象手动配置。API Key 从 `DEEPSEEK_API_KEY` 或 `OPENAI_API_KEY` 环境变量读取。

## 关键业务规则

- **双向校准**：口头时间仅作初始值，票面真实出发时间覆盖校准
- **虚拟行程**：连转派遣自动插入金额为 0 的虚拟往返行程以满足系统闭环校验
- **市内交通**：不执行 60/20 限额扣减，全额保留并生成 Excel 导入表
- **一等座降级**：自动按二等座金额填报，差额由个人承担，生成签字声明
- **换乘判定**：到达地既非派遣地也非工作地时强制选"是"
