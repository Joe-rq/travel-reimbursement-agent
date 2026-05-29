# 后端架构设计

## 适用范围

TypeScript Agent 后端 + Python 执行引擎。无独立微服务，采用单进程 Node.js + 子进程 Python 的混合架构。

## 服务边界

### TypeScript Agent（Node.js 主进程）

- **agent.ts**：初始化 pi-agent-core，注册 6 个 Tools，加载系统提示词，管理多轮对话上下文
- **server.ts**：HTTP 服务器（端口 3000），提供 REST API + SSE 实时推送
- **session-store.ts**：会话状态 JSON 持久化，支持重启恢复

### Python 引擎（子进程）

- **engines/invoice-processor/**：独立 Python 项目，通过 uv 管理 `.venv`
- 被 TS 侧通过 `child_process.exec` 调用，参数序列化为命令行 JSON，结果通过 stdout JSON 返回
- 负责：OCR 提取、PDF 转图片、A4 拼接 PDF 生成、Excel 导出

### 桥接层

- **pyBridge.ts**：封装 `child_process.exec` 调用，处理参数序列化、stdout 解析、临时脚本清理
- 路径通过 `PYTHON_PATH` 和 `INVOICE_PROCESSOR_SRC` 环境变量配置，默认回退到 `engines/invoice-processor/`
- `.env` 自动合并 invoice-processor 目录下的 `.env`

## CLI 接入面

CLI 模式通过 `npm run dev` 启动，基于 readline 的交互循环：
- 用户输入文本 → Agent 处理 → 输出工具调用结果和对话响应
- 订阅 Agent 事件流（tool_start / tool_end / message），实时显示处理进度

## API 接入面

HTTP 服务器（`npm run server`）提供：

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/chat` | POST | 发送消息，返回 SSE 事件流 |
| `/api/upload` | POST | 上传文件到指定派遣目录 |
| `/api/sessions` | GET | 列出所有会话 |

SSE 事件类型：`agent_message`、`tool_start`、`tool_end`、`tool_error`、`complete`

## 数据流

```
用户输入（CLI / HTTP）
    ↓
pi-agent-core（多轮对话 + 工具编排）
    ↓
AgentTool 调用链
    ├── scanInbox → FileScanner → 文件系统
    ├── extractInvoices → PyBridge → child_process → Python OCR
    ├── solveTimeline → TimelineSolver（纯计算）
    ├── auditCompliance → ComplianceAuditor（纯计算）
    ├── processScreenshots → AiVisionScanner → GLM API
    └── generateDeliverables → DocGenerator + PyBridge → 文件系统输出
    ↓
Session Store（JSON 持久化）
```

## 维护规则

- 每次服务边界、CLI/API 接入契约、数据流、存储或外部依赖发生变化后，必须检查并更新本文件。
