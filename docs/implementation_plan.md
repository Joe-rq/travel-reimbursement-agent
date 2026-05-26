# 差旅发票智能管家 (Reimbursement Agent) 实施方案

> **目标**: 在 `reimbursement-agent` 创建一个独立的 TypeScript 项目。使用 `pi-mono` 中的 `@mariozechner/pi-agent-core` 作为 Agent 脑，跨进程驱动已有的 Python `invoice-processor` 进行发票提取、OCR 和 A4 拼接，最终为用户生成闭源报销系统的**”一键填报指南卡片”**和可以直接导入的网约车 Excel 汇总表。

---

## 1. 拟新建的组件与文件结构

我们将在 `reimbursement-agent` 初始化全新的工程结构：

```
reimbursement-agent/
├── package.json                # 定义依赖 (@mariozechner/pi-agent-core, tsx, typebox 等)
├── tsconfig.json               # TS 编译配置
├── README.md                   # 开发者文档
└── src/
    ├── index.ts                # 交互式 CLI 入口 (订阅事件、读取控制台输入)
    ├── agent.ts                # pi-agent-core Agent 初始化 (注入 Tools, 设定 GLM 提示词)
    ├── models/
    │   └── travel.ts           # 差旅、行程及票据 TS 数据模型
    └── tools/                  # 注入 Agent 的核心工具集 (TS 实现)
        ├── fileScanner.ts      # 扫描收件箱 (Inbox) 与出差派遣单目录，剔除重复 MD5，自动匹配文件
        ├── pyBridge.ts         # 跨进程调用 Python 提取器的桥梁 (调用 invoice-processor 资产)
        ├── timelineSolver.ts   # 连转行程链计算器，自动判定换乘与未闭环，生成 0 金额虚拟行程
        ├── complianceAuditor.ts# 核心审计引擎：逐条审查机票保险、高座差额、住宿天数比对等（市内车费全额保留，不作扣减）
        ├── docGenerator.ts     # 生成“填报指南对照表.md”及自愿扣减/责任自负声明 PDF
        └── aiVisionScanner.ts  # 调用 AI Vision 自动分析微信聊天与邮件截图，完成智能分类与命名
```

---

## 2. 系统架构参考

完整的分层架构图、数据流与工具调用链详见 [`architecture.md`](architecture.md)。

---

## 3. 详细技术实现方案

### 3.1 跨进程调用 (pyBridge.ts)
* **原理**: TS 通过 `child_process.exec` 或 `spawn` 调起 Python 虚拟环境中的脚本。
* **接口设计**:
  ```typescript
  export async function runOcrExtractor(pdfPath: string): Promise<any> {
    const pythonExe = process.env.PYTHON_PATH || path.resolve(projectRoot, '../invoice-processor/.venv/Scripts/python.exe');
    const script = process.env.INVOICE_PROCESSOR_SRC
      ? `${process.env.INVOICE_PROCESSOR_SRC}/ai_extractor.py`
      : path.resolve(projectRoot, '../invoice-processor/src/ai_extractor.py');
    // 执行并返回 JSON 数据...
  }
  ```

### 3.2 双向时间校准与虚拟行程生成 (timelineSolver.ts)
* **核心算法**:
  1. 用户口述：“3月15日去厦门，27日回成都”。
  2. 火车票解析出：`乘车日期=2026-03-15`，`出发时间=08:30`，`到达时间=15:45`。
  3. **校准**：自动更新时间轴节点，精准记录出发时间为 `2026-03-15 08:30`。
  4. **分裂检测**：若出差 A（截止 3.15 厦门）和出差 B（开始 3.15 厦门）发生连转：
     * 在 A 报销单尾部插入虚拟行程：厦门 ➔ 成都（时间自动加 2 小时，数量 0，金额 0，备注“未返回直接连转”）。
     * 在 B 报销单头部插入虚拟行程：成都 ➔ 厦门（时间自动减 2 小时，数量 0，金额 0）。

### 3.3 15 条报销硬规强校验 (complianceAuditor.ts)
我们将用严格的业务逻辑代码去翻译 15 条规范：
* **市内交通（网约车/出租车）处理（最新调整）**：
  * **不执行 60/20 扣减**。
  * 逐行验证乘车时间是否在派遣时间窗口内。
  * 直接利用 Python 执行器提取所有行程明细，生成符合格式的 `合并结果_*.xlsx` 和 `网约车行程汇总.xlsx` 作为系统的导入数据。
* **规则 8 (一等座降级处理)**：
  * 检测到座位为 `一等座/商务座` ➔ 触发警告，要求计算差额。
  * 自动搜索同车次二等座金额 ➔ 填充单据金额为二等座金额 ➔ 生成一等座签字声明。

### 3.4 AI Vision 多模态分析 (aiVisionScanner.ts)
* **逻辑**: 封装 `@mariozechner/pi-ai` 接口，将微信图片转为 Base64，调用 GLM 多模态能力：
  * **提示词**: *"请分析这张报销审批截图。它是否是主管对‘特殊住宿/自驾车/顺风车’的同意确认？如果是，请提取主管签字/同意的态度，并提取截图里提到的任何报销单号。"*
  * **输出命名**: 识别成功后自动改写为：`主管同意特殊住宿_[报销单号].jpg`。

---

## 4. 验证与测试方案

### 4.1 真实测试样本 (Golden Dataset)
我们将以你今年真实的未报销数据和已报销数据为靶子：
1. **测试 A**：扫描派遣目录中的 `884803-2026.3.15-2026.3.27` 和 `884804-2026.3.27-2026.4.16`。
   * 预期：检测到 884803 与 884804 属同一天交接的连转派遣，自动推导虚拟行程，并将 884804 中的“5月20日”火车票识别为超限误放，提醒用户移出。
2. **测试 B**：自动识别 `884804` 中的 `微信图片_*.jpg`，验证 AI 视觉能否准确读取微信文字，重命名为主管同意证明并分类。

### 4.2 交付产物验证
* 检查输出目录下是否成功生成完美匹配系统 UI 字段的 `填报指南对照表.md`。
* 检查拼接 A4 PDF 是否完全留出左侧 3cm，且排版规整。
