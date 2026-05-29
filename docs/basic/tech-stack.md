# 项目技术栈

## 运行环境

- **Node.js >= 20**（TypeScript 后端 + HTTP 服务器）
- **Python >= 3.10**（OCR / PDF 处理引擎，通过 uv 管理虚拟环境）
- **操作系统**：Windows（开发与运行环境）

## 核心依赖

### TypeScript 后端

| 依赖 | 版本 | 用途 |
|------|------|------|
| `@mariozechner/pi-agent-core` | ^0.73.1 | Agent 核心：多轮对话、工具编排、状态管理 |
| `@mariozechner/pi-ai` | ^0.73.1 | LLM 接入层（OpenAI 兼容） |
| `@sinclair/typebox` | ^0.32.35 | 运行时类型校验（JSON Schema） |
| `dotenv` | ^16.4.5 | 环境变量加载 |
| `typescript` | ^5.7.3 | 类型系统 |
| `vitest` | ^4.1.7 | 单元测试 |

### React 前端

| 依赖 | 版本 | 用途 |
|------|------|------|
| `react` / `react-dom` | ^18.3.1 | UI 框架 |
| `vite` | ^6.0.7 | 构建工具 |
| `tailwindcss` | ^4.0.0 | 样式系统 |
| `react-markdown` + `remark-gfm` | ^10.1.0 / ^4.0.1 | Markdown 渲染 |

### Python 引擎

| 依赖 | 用途 |
|------|------|
| `PyMuPDF (fitz)` | PDF 解析与转图片 |
| `pdfplumber` | PDF 文本提取 |
| `reportlab` | PDF 生成（拼接、声明） |
| `openpyxl` | Excel 导出（网约车行程） |
| `Pillow` | 图片处理 |
| `pandas` | 数据清洗 |

### 外部 API

| 服务 | 用途 | 配置 |
|------|------|------|
| DeepSeek V4 Flash | Agent 主推理（OpenAI 兼容接口） | `DEEPSEEK_API_KEY` |
| ZhipuAI GLM-4V Flash | AI Vision 截图识别（免费，限流） | `ZHIPU_API_KEY` |

## 工具链

| 命令 | 说明 |
|------|------|
| `npm run dev` | CLI 交互开发模式 |
| `npm run server` | HTTP API 服务器 |
| `npm run build` | 编译 TypeScript |
| `npm run check` | 类型检查 |
| `npm run test` | 运行测试 |

## 维护规则

- 每次新增、移除或升级核心依赖、运行时和工具链后，必须检查并更新本文件。
