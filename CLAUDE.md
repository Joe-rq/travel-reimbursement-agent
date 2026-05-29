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

<!-- OPENPRD:CLAUDE:START -->
## OpenPrd Harness

本项目由 OpenPrd 管理。Agent 应优先遵循 repo-local skills 和 hooks；`AGENTS.md` 只保留轻量入口合同。

### Scope

- skill 路由放在 `openprd-router`，命令清单放在 command catalog，强约束放在 hooks。
- `AGENTS.md` 只说明入口、默认行为和高风险门禁，不再承载静态长清单。

### Entry Points

- 先读 `skills/openprd-router/SKILL.md`；在生成的 Codex / Claude 环境里，优先读同名 `openprd-router` skill。
- 需要具体命令时，优先读 `.openprd/harness/command-catalog.md`，不要继续把命令清单膨胀回 `AGENTS.md`。
- `$openprd-shared`：共用语言、文档影响、敏感信息、浏览器安全、小程序验证、产品文案与 i18n 规则。
- `$openprd-harness`：主工作流、`run/loop`、需求入口、review/change/tasks 与执行节奏。
- `$openprd-benchmark-router`：外部技术、公开 GitHub 仓库、benchmark/对标/最佳实践路由。
- `$openprd-standards` / `$openprd-quality`：`docs/basic/`、就绪验证、EVO 门禁、知识沉淀。
- `$openprd-diagram-review` / `$openprd-discovery-loop`：可视评审与长时间只读挖掘。

### 默认行为

1. 动手前先从 `.openprd/` 重建状态，并先运行 `openprd run . --context`；它是建议上下文，不是自动执行指令。
2. 规划、分析、架构评审、“怎么改”或“会动哪些文件”类请求保持只读；只有用户明确要求实现、继续任务、深度调研、对标复刻或提交时才进入执行。
3. 先分流再执行：L0 小修（空格、错别字、按钮文案、简单样式、明确 bugfix）直接处理并事后说明；L1 中等改动先在对话内给 mini-plan 再执行；L2 新产品、模块或工作流需求先走 requirement intake，再 `review/change/tasks`，最后才实现。`review.html` 是稳定评审 artifact，不再默认等于唯一的人类停顿点；默认按 decision-points approval policy 执行，只有当前 lane 仍要求人类决策时才在 final answer 主体里停下请求确认。
4. 纯图片、封面图、配图、海报、插画、图标、贴纸、mockup 或“先看样子”请求默认直接使用 Codex 原生 Image 2；其中 logo、icon、avatar、badge 等开发素材在用户未明确要求场景化展示时，默认按独立素材输出（standalone asset）生成：全画布单主体，不额外添加卡片、设备框或其他展示容器；只有进入实现阶段且已有参考图时，才使用 `openprd visual-compare`。
5. 用户给出会话 ID 并要求继续时，按工具无关的历史会话续接；不要要求工具专属 ID，也不要用当前 active change 或相似历史替代指定会话。
6. 代码修改完成后、最终回复前，针对本轮实际 touched code files 运行 `openprd dev-check . <file...>`；宣称准备就绪前，运行 `openprd standards . --verify`、`openprd quality . --verify` 和 `openprd run . --verify`。

### Hook-Enforced Gates

- requirement：需求未完成 `clarify/review/change/tasks` 前阻断实现写入；tasks 就绪后，只有用户原始意图已明确要求实现，或后续明确发出执行指令时才放行。
- research：公开 GitHub 架构/对标先 DeepWiki；第三方技术用法、配置、限制、版本差异或迁移先查本地证据，不足时再按 `resolve_library_id -> query_docs` 使用 Context7。
- skill-visualization：修改 skill、`SKILL.md`、`AGENTS.md` 或相关 workflow 前，先输出彩色 Mermaid 方案并等待用户确认。
- secrets / weapp / browser / copy：分别处理 `secrets-vault`、`weapp-dev-mcp`、窗口归属与 i18n/普通用户文案提醒。
- 需要细节时，读 router 指向的 skill 和 command catalog，而不是继续扩写 `AGENTS.md`。

### High-Risk Gate

Before freeze, handoff, accepted spec apply/archive, commit, push, release, or publish, ensure `openprd standards . --verify`, `openprd quality . --verify`, `openprd run . --verify`, and `openprd doctor .` are healthy.
If the quality report says `productionReady=false`, do not claim readiness; list the missing evidence or gates.
The only baseline documentation path is `docs/basic/`.
<!-- OPENPRD:CLAUDE:END -->
