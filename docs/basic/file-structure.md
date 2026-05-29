# 项目文件结构

## 项目定位

差旅报销填报准备副驾驶。TypeScript Agent 核心 + Python OCR 引擎 + React Web UI。运行入口为 CLI (`tsx src/index.ts`) 或 HTTP 服务器 (`tsx src/server.ts`)。

## 核心目录

```
reimbursement-agent/
├── src/                           # TypeScript 后端源码
│   ├── index.ts                   # CLI 入口（readline 交互循环）
│   ├── agent.ts                   # Agent 核心：初始化 pi-agent-core，注册 6 个 Tools
│   ├── server.ts                  # HTTP API 服务器（REST + SSE）
│   ├── session-store.ts           # 会话 JSON 持久化
│   ├── models/
│   │   ├── travel.ts              # 共享数据结构（TripRecord / DispatchContext / VirtualTrip 等）
│   │   └── llm.ts                 # LLM 配置（DeepSeek 模型定义）
│   ├── prompts/
│   │   └── system.md              # Agent 系统提示词
│   └── tools/                     # 6 个注入 Agent 的工具 + 辅助模块
│       ├── fileScanner.ts         # scanInbox — MD5 去重 + 文件名解析 + 日期错位检测
│       ├── pyBridge.ts            # extractInboxes — child_process 调用 Python OCR
│       ├── timelineSolver.ts      # solveTimeline — 双向校准 + 虚拟行程分裂
│       ├── complianceAuditor.ts   # auditCompliance — 15 条硬规逐条审计
│       ├── aiVisionScanner.ts     # processScreenshots — GLM 多模态截图识别
│       ├── docGenerator.ts        # generateDeliverables — 填报指南 + 声明 + PDF
│       ├── invoiceClassifier.ts   # 票据分类器
│       ├── invoiceOcr.ts          # OCR 提取器
│       ├── ocrPrompts.ts          # OCR 提示词模板
│       ├── errorHandler.ts        # 异常处理与降级
│       └── agentLogger.ts         # Agent 事件日志（JSONL）
├── frontend/                      # React Web UI
│   ├── src/
│   │   ├── App.tsx                # 主应用组件
│   │   ├── main.tsx               # 入口
│   │   ├── components/            # UI 组件
│   │   │   ├── ChatPane.tsx       # 对话面板
│   │   │   ├── ChatComposer.tsx   # 消息输入
│   │   │   ├── ToolCard.tsx       # 工具结果卡片
│   │   │   ├── TimelineCard.tsx   # 时间线可视化
│   │   │   ├── CompliancePanel.tsx# 合规审计面板
│   │   │   ├── ConversationSidebar.tsx # 会话列表
│   │   │   ├── ResultDownload.tsx # 下载成果包
│   │   │   └── ...                # 其他 UI 组件
│   │   ├── hooks/useChat.ts       # SSE 对话 Hook
│   │   ├── lib/                   # 工具函数
│   │   └── api/                   # API 调用层
│   └── package.json
├── engines/
│   └── invoice-processor/         # Python 执行引擎
│       ├── .venv/                 # Python 虚拟环境（uv 管理）
│       └── src/
│           ├── extraction/        # OCR / 城市 / 行程提取
│           ├── export/            # Excel + PDF 生成
│           ├── classification/    # 票据分类
│           └── utils/             # PDF 转换 / 审计日志
├── docs/                          # 项目文档
│   ├── basic/                     # OpenPRD 基线文档
│   ├── prd.md                     # 产品需求文档
│   ├── architecture.md            # 系统架构（含可视化图表）
│   └── implementation_plan.md     # 实施方案
├── vitest.config.ts               # 测试配置
├── tsconfig.json                  # TypeScript 配置
└── .env                           # 环境变量
```

## 文件组织规则

- 新增文件时，应同步确认所在文件夹说明书是否需要更新。
- 跨模块移动文件时，应更新本文件中的目录结构和职责说明。

## 维护规则

- 每次新增、删除、移动目录或核心文件后，必须检查并更新本文件。
- 本文档只记录项目结构事实，不承载具体功能需求细节。
