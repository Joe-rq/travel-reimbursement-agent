# 前端开发规范

## 适用范围

`frontend/` 目录下的 React Web UI。用户通过浏览器与 Agent 交互的界面。

## 界面结构

采用单页面布局，核心区域：

| 区域 | 组件 | 说明 |
|------|------|------|
| 侧边栏 | `ConversationSidebar` | 会话列表，切换历史会话 |
| 对话面板 | `ChatPane` | 主对话区域，显示用户和 Agent 消息 |
| 消息输入 | `ChatComposer` | 文本输入框 + 发送按钮 |
| 工具卡片 | `ToolCard` | 渲染 Agent 工具调用结果（表格/列表/状态） |
| 时间线 | `TimelineCard` | 可视化行程时间线 |
| 合规面板 | `CompliancePanel` | 审计结果展示 |
| 下载 | `ResultDownload` | 成果包下载链接 |
| 空状态 | `EmptyState` | 无会话时的引导页 |

### 组件层级

```
App
├── ConversationSidebar
└── ChatPane
    ├── UserMessage
    ├── AssistantMessage (react-markdown)
    └── ToolCard (per tool result)
```

## 交互规范

- **消息流**：通过 SSE (`useChat` hook) 实时接收 Agent 响应，逐字渲染
- **Markdown 渲染**：`react-markdown` + `remark-gfm`，支持表格、列表、代码块
- **工具结果**：每个工具调用显示为独立卡片，包含耗时、状态标签、结果数据
- **空状态**：新用户首次访问时展示引导说明

## 技术约定

- **样式**：Tailwind CSS v4，原子化 class，无自定义 CSS 文件
- **状态管理**：无全局状态库，通过 React hooks + SSE 事件管理
- **API 层**：`frontend/src/api/` 目录，封装 HTTP 请求
- **类型**：`frontend/src/types.ts` 集中定义 TypeScript 接口

## 维护规则

- 每次新增界面模式、组件规范或交互规则后，必须检查并更新本文件。
