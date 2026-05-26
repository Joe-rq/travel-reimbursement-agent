# 差旅发票智能管家 (Reimbursement Agent) 🖨️💼

基于 `pi-mono` (TS Agent Core) 与 `invoice-processor` (Python 提取引擎) 强强联手打造的差旅与发票整理智能体。

专为闭源、无 API 接口的企业报销系统设计，作为一个 **“填报准备副驾驶 (Reimbursement Copilot)”**，自动为你算清每一笔账，做好填报前的完美准备工作。

---

## 🌟 核心特色功能

1. **粗粒度口述 ➔ 双向校准精确到分钟 (Bidirectional Calibration)**：
   * 你只需要对智能体说：“我3月15日出发去厦门出差，27日回成都”。
   * 智能体通过扫描你的火车票、机票 PDF，自动提取上面的真实乘车时间，反向精准微调口述时间线为 `2026-03-15 08:30`，免去手工核对分钟的痛苦。

2. **多连转派遣单 ➔ 自动分裂与虚拟行程生成**：
   * 自动识别“厦门出差刚结束直接进场太康”等连续派遣且中途不回工作地成都的逻辑。
   * 自动在 Form 1 生成一个“前往工作地（虚拟）”行程，在 Form 2 生成“工作地前往项目（虚拟）”行程，自动微调两小时并填充合规备注文案。

3. **15条报销硬规一键审计**：
   * **机票保险核减**（规则3）
   * **酒店天数交叉对账**（规则4，发票天数 == 实际天数 == 住宿说明天数）
   * **市内车费（网约车/出租车）**：无需扣减，完整提取网约车行程明细并合并导出为 Excel 导入文件（规则5）。
   * **一等座降级**：自动核算二等座差额并生成自愿降级说明（规则8）。

4. **微信审批截图 ➔ AI Vision 自动归档命名**：
   * 自动扫描 Inbox 中的 `微信图片_*.jpg`，通过 AI Vision 读懂图片内容，如果包含主管对“自驾、拼车、特殊住宿”的“同意”文字，自动将其重命名为标准附件名（如：`主管同意特殊住宿_884804.jpg`）并归档。

---

## 📁 项目目录结构

```
reimbursement-agent/
├── docs/                       # 文档目录
│   ├── prd.md                  # 产品需求文档 (PRD)
│   └── implementation_plan.md  # 详细实施方案
├── src/
│   ├── index.ts                # 交互式命令行入口 (CLI)
│   ├── agent.ts                # pi-agent-core Agent 初始化与设定
│   ├── models/
│   │   └── travel.ts           # 差旅、行程、票据数据结构
│   └── tools/                  # 注入 Agent 的核心 TS 工具集
│       ├── fileScanner.ts      # 扫描收件箱与派遣单
│       ├── pyBridge.ts         # 跨进程调用 Python 提取器的桥梁
│       ├── timelineSolver.ts   # 行程链计算与虚拟行程分裂
│       ├── complianceAuditor.ts# 报销合规审计逻辑
│       ├── docGenerator.ts     # 导出指南对照表和手签声明 PDF
│       └── aiVisionScanner.ts  # AI Vision 识别重命名微信/邮件审批截图
├── package.json
└── tsconfig.json
```

---

## 🏗️ 系统架构

详见 [`docs/architecture.md`](docs/architecture.md)，包含：
- **分层架构总览图** — 用户层 / 应用层 / 智能层 / 数据层 / 引擎层 / 外部服务
- **六步闭环工作流** — 从扫描收件箱到产物生成的完整数据流
- **跨进程桥接设计** — TS Agent ↔ Python 引擎的通信机制
- **前端架构** — React + Vite + SSE 实时推送
- **LLM 模型分工** — DeepSeek (推理) + GLM (Vision)

---

## 🚀 快速启动

### 1. 安装 TS 开发依赖与本地链接
首先确保你本地已经构建了 `pi-mono` 项目（须在 `../pi-mono`）：
```bash
# 在 pi-mono 目录下：
npm install
npm run build
```

然后，在当前项目下进行依赖安装：
```bash
npm install
```

### 2. 配置环境变量
复制 `.env.example` 为 `.env`，填入实际配置：
```bash
cp .env.example .env
```

### 3. 一键运行开发模式
```bash
npm run dev
```
进入 CLI 交互界面，即可通过键盘输入和口述文字，开启你的“差旅发票智能管家”之旅！
