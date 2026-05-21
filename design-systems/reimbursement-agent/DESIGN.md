# Reimbursement Agent

> Category: Productivity & SaaS
> 企业差旅报销填报辅助系统。清晰、可信、高效。

## 1. Visual Theme & Atmosphere

差旅发票智能管家的视觉语言围绕"清晰、可信、高效"三个关键词展开。作为一款面向企业差旅报销场景的工具型产品，界面需要在信息密度和可读性之间取得精确平衡。

整体氛围偏向"专业工具感"而非"消费级应用"。色彩系统采用高对比度的浅色主题，确保在长时间填报对照时不会视觉疲劳。

**Key Characteristics:**
- 浅色高对比主题：白色卡片在浅灰背景上形成清晰的层次
- 双主色系统：行政蓝（#2563EB）用于主操作，翡翠绿（#059669）用于成功/合规状态
- 数据卡片化：每一条行程、每一张发票都封装为独立的信息卡片
- 状态可视化：通过颜色、图标、标签三重编码传递合规/警告/错误状态
- 等宽数字：金额、日期、单号等数据使用等宽字体，确保对齐和快速扫描

## 2. Color Palette & Roles

### Background Surfaces
- **Page Background** (`#F8FAFC`): 页面底色
- **Card Surface** (`#FFFFFF`): 卡片/面板背景
- **Elevated Surface** (`#F1F5F9`):  elevated 表面
- **Warm Surface** (`#FEFCE8`): 暖色提示区

### Text & Content
- **Primary Text** (`#0F172A`): 主文本
- **Secondary Text** (`#475569`): 次级文本
- **Muted Text** (`#94A3B8`): 弱化文本
- **Inverse Text** (`#FFFFFF`): 反色文本

### Brand & Accent
- **Brand Blue** (`#2563EB`): 品牌主色
- **Brand Blue Hover** (`#1D4ED8`): 品牌悬停
- **Brand Blue Active** (`#1E40AF`): 品牌按下
- **Brand Blue Light** (`#DBEAFE`): 品牌浅色

### Status Colors
- **Success** (`#059669`): 成功/合规
- **Success Light** (`#D1FAE5`): 成功浅色背景
- **Warning** (`#D97706`): 警告
- **Warning Light** (`#FEF3C7`): 警告浅色背景
- **Danger** (`#DC2626`): 错误/超标
- **Danger Light** (`#FEE2E2`): 错误浅色背景
- **Info** (`#0891B2`): 信息
- **Info Light** (`#CFFAFE`): 信息浅色背景

### Border & Divider
- **Border Default** (`#E2E8F0`): 默认边框
- **Border Strong** (`#CBD5E1`): 强调边框
- **Border Subtle** (`#F1F5F9`): 极淡边框

## 3. Typography Rules

### Font Family
- **Primary**: `Inter`, with fallbacks: `-apple-system, system-ui, Segoe UI, Roboto, Helvetica Neue, sans-serif`
- **Monospace**: `JetBrains Mono`, with fallbacks: `ui-monospace, SF Mono, Menlo, Consolas, monospace`

### Hierarchy

| Role | Font | Size | Weight | Line Height | Notes |
|------|------|------|--------|-------------|-------|
| Page Title | Inter | 28px | 700 | 1.2 | 页面主标题 |
| Section Title | Inter | 20px | 600 | 1.3 | 区块标题 |
| Card Title | Inter | 16px | 600 | 1.4 | 卡片内标题 |
| Body | Inter | 14px | 400 | 1.5 | 正文 |
| Body Emphasis | Inter | 14px | 500 | 1.5 | 强调正文 |
| Label | Inter | 13px | 500 | 1.4 | 表单标签 |
| Caption | Inter | 12px | 400 | 1.4 | 辅助说明 |
| Mono Data | JetBrains Mono | 14px | 500 | 1.4 | 金额、日期、单号 |
| Mono Small | JetBrains Mono | 12px | 400 | 1.4 | 小字号数据 |

### Principles
- 数据对齐优先：所有金额、日期、单号使用等宽字体，启用 `font-variant-numeric: tabular-nums`
- 层级通过 weight 区分：400/500/600/700 四级字重
- 标题紧凑，正文舒展
- 负字距仅用于大标题

## 4. Spacing & Grid

### Spacing Scale
- Base unit: 4px
- Scale: 4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px, 64px

### Grid System
- **Desktop (>=1024px)**: 12-column grid, max-width 1200px, gutter 24px
- **Tablet (640-1023px)**: 8-column grid, gutter 16px
- **Mobile (<640px)**: 4-column grid, gutter 12px

### Section Rhythm
- Desktop: 40px vertical padding between sections
- Tablet: 32px
- Mobile: 24px

## 5. Layout & Composition

### Page Structure
- 顶部：页面标题 + 派遣单号/报销人信息
- 主体：垂直堆叠的信息区块
- 区块顺序：合规审计提醒 -> 行程新增对照表 -> 报销明细汇总 -> 附件清单

### Card Layout
- 每条行程段为一个独立卡片
- 卡片内部采用两栏布局：左侧为系统 UI 字段名，右侧为填报值
- 虚拟行程卡片使用左侧 4px 青色边框区分
- 超标/警告行程卡片使用左侧 4px 琥珀色边框区分

### Data Table Layout
- 报销明细汇总使用表格形式
- 表头浅灰背景，数据行纯白交替
- 金额列右对齐，其他列左对齐
- 状态列使用标签（badge）形式

## 6. Components

### Buttons
- **Primary**: bg `#2563EB`, text `#FFFFFF`, radius 6px, padding 8px 16px, font 14px weight 500
  - Hover: bg `#1D4ED8`, translateY(-1px)
  - Active: bg `#1E40AF`, translateY(0)
  - Focus: ring 3px `#BFDBFE`
- **Secondary**: bg `#FFFFFF`, text `#2563EB`, border 1px `#2563EB`, radius 6px
  - Hover: bg `#EFF6FF`
- **Ghost**: bg transparent, text `#475569`, border 1px `#E2E8F0`
  - Hover: bg `#F8FAFC`

### Cards
- bg `#FFFFFF`, border 1px `#E2E8F0`, radius 8px
- Padding: 16px-20px
- 无默认阴影，hover 时添加 subtle shadow
- 状态变体：
  - 默认：无左侧边框
  - 成功/合规：左侧 4px `#059669`
  - 警告：左侧 4px `#D97706`
  - 错误：左侧 4px `#DC2626`
  - 信息/虚拟：左侧 4px `#0891B2`

### Badges / Status Tags
- 圆角 pill (radius 9999px)
- 四种语义变体：
  - Success: bg `#D1FAE5`, text `#059669`
  - Warning: bg `#FEF3C7`, text `#D97706`
  - Danger: bg `#FEE2E2`, text `#DC2626`
  - Info: bg `#CFFAFE`, text `#0891B2`
- Font: 12px weight 500, padding 2px 8px

### Inputs (只读展示)
- bg `#F8FAFC`, border 1px `#E2E8F0`, radius 6px
- 内部文字使用等宽字体，模拟系统输入框
- 可复制状态：右侧显示复制图标按钮

### Data Rows
- 字段名：13px `#475569` weight 500
- 字段值：14px `#0F172A`，金额/日期使用等宽字体
- 行间距 12px，字段间用细线分隔

### Checklist Items
- 复选框 + 文字描述
- 已完成项：文字带删除线，颜色变 muted
- 未完成项：正常显示

## 7. Motion & Interaction

- **Card hover**: translateY(-2px) + subtle shadow, 150ms ease-out
- **Button hover**: background-color change + translateY(-1px), 120ms
- **Copy feedback**: 点击复制后显示"已复制"tooltip，2秒后消失
- **Status transition**: 状态标签颜色变化使用 200ms 过渡
- **Accordion expand**: height 0 -> auto 使用 grid-template-rows 动画，200ms
- **Ease curve**: `cubic-bezier(0.2, 0, 0, 1)` for enter

## 8. Voice & Brand

- **语调**：专业、简洁、有指导性
- **用词**：使用报销系统实际字段名，避免创造新词汇
- **提示文案**：以动词开头，明确告诉用户下一步该做什么
- **状态描述**：直接说明结果，不绕弯子
- **emoji 使用**：适度使用作为视觉锚点，但不过度装饰

## 9. Anti-patterns

- 不要使用渐变色背景 — 保持纯色，确保打印友好
- 不要使用阴影作为主要层次手段 — 依靠边框和背景色差异
- 不要在一屏内使用超过 3 种状态色 — 避免视觉混乱
- 不要使用斜体或装饰性字体 — 保持数据的可读性和严肃感
- 不要让金额/日期使用非等宽字体 — 对齐是数据可读性的关键
- 不要使用模棱两可的状态描述 — 报销合规需要明确结论
- 不要隐藏关键合规信息 — 超标、警告必须在首屏可见
- 不要使用纯黑（#000000）文字 — 使用 `#0F172A` 降低对比度刺眼感
