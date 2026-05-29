# 差旅发票智能管家 (Reimbursement Agent)

基于 `pi-agent-core` (TS Agent) 与 `invoice-processor` (Python 引擎) 打造的差旅报销填报准备副驾驶。

专为闭源、无 API 接口的企业报销系统设计，自动完成 OCR 提取、时间线校准、合规审计、虚拟行程分裂，生成一键填报对照卡片。

---

## 核心特色

- **双向校准** — 口述粗略时间，票面精确时间自动覆盖校准
- **连转虚拟行程** — 多派遣连转自动插入金额为 0 的虚拟往返行程
- **15 条硬规审计** — 机票保险核减、酒店天数交叉、一等座降级等全自动检查
- **AI Vision 截图** — 微信审批截图自动识别、重命名并归档
- **双模式运行** — CLI 交互 + Web UI（React + SSE 实时推送）

---

## 项目结构

```
reimbursement-agent/
├── src/                           # TypeScript 后端
│   ├── index.ts                   # CLI 入口
│   ├── agent.ts                   # Agent 核心（pi-agent-core + 6 Tools）
│   ├── server.ts                  # HTTP API 服务器（REST + SSE）
│   ├── session-store.ts           # 会话 JSON 持久化
│   ├── models/travel.ts           # 共享数据结构
│   └── tools/                     # Agent 工具集
│       ├── fileScanner.ts         #   扫描收件箱 / MD5 去重
│       ├── pyBridge.ts            #   Python 桥接（child_process）
│       ├── timelineSolver.ts      #   时间线校准 + 虚拟行程
│       ├── complianceAuditor.ts   #   15 条合规审计
│       ├── aiVisionScanner.ts     #   AI Vision 截图识别
│       └── docGenerator.ts        #   填报指南 + 声明 PDF 生成
├── frontend/                      # React Web UI（Vite + Tailwind）
├── engines/invoice-processor/     # Python 执行引擎（OCR / PDF / Excel）
├── docs/                          # 项目文档
│   ├── basic/                     #   基线文档（PRD / 技术栈 / 架构）
│   ├── prd.md                     #   产品需求文档
│   └── architecture.md            #   系统架构（含可视化图表）
├── vitest.config.ts
├── tsconfig.json
└── .env.example
```

---

## 快速启动

### 1. 安装依赖

```bash
npm install
```

### 2. 初始化 Python 引擎

```bash
cd engines/invoice-processor
uv sync
cd ../..
```

### 3. 配置环境变量

```bash
cp .env.example .env
```

必填项：
- `DEEPSEEK_API_KEY` — Agent 推理模型
- `ZHIPU_API_KEY` — AI Vision 截图识别
- `USER_NAME` — 报销人姓名

### 4. 运行

```bash
# CLI 交互模式
npm run dev

# Web UI 模式（浏览器访问 http://localhost:3000）
npm run server
```

---

## 开发命令

| 命令 | 说明 |
|------|------|
| `npm run dev` | CLI 交互开发模式 |
| `npm run server` | HTTP API + Web UI 服务器 |
| `npm run build` | 编译 TypeScript |
| `npm run check` | 类型检查（`tsc --noEmit`） |
| `npm run test` | 运行全部测试 |
| `npm run test:watch` | 监听模式运行测试 |

---

## 技术栈

**后端**：Node.js >= 20 / TypeScript 5.7 / pi-agent-core / Vitest
**前端**：React 18 / Vite 6 / Tailwind CSS 4 / react-markdown
**Python**：>= 3.10 / PyMuPDF / reportlab / openpyxl / Pillow
**LLM**：DeepSeek V4 Flash（主推理）+ ZhipuAI GLM-4V Flash（AI Vision）

---

## 系统架构

详见 [`docs/architecture.md`](docs/architecture.md)，包含分层架构图、六步闭环工作流、跨进程桥接设计和 LLM 模型分工。
