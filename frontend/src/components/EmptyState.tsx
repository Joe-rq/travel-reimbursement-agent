interface Props {
  onSelect: (text: string) => void
}

const EXAMPLES = [
  {
    icon: '📂',
    title: '完整报销流程',
    tag: '全流程',
    prompt: '请扫描 D:/Works/发票/2026泰康/ 中的 884803 和 884804 派遣文件夹，我3月15日出发去厦门，27日转战武汉，4月16日返回成都。帮我一键生成报销对照卡片！',
  },
  {
    icon: '🔍',
    title: '发票 OCR 解析',
    tag: '单步',
    prompt: '请提取 /Users/joe/发票/ 目录下所有 PDF 发票的行程信息',
  },
  {
    icon: '⚖️',
    title: '合规审计检查',
    tag: '审计',
    prompt: '帮我审计 884803 派遣单的报销合规性，派遣地厦门，日期范围 2026-03-15 到 2026-04-16',
  },
]

export function EmptyState({ onSelect }: Props) {
  return (
    <div className="flex flex-col items-center justify-center h-full max-w-2xl mx-auto px-4">
      <div className="text-center mb-8">
        <div className="text-4xl mb-4">💼</div>
        <h2 className="text-xl font-semibold text-[var(--fg)] mb-2">
          差旅发票智能管家
        </h2>
        <p className="text-sm text-[var(--muted)]">
          上传发票文件，口述出差行程，AI 自动完成 OCR、时序校准与合规审计
        </p>
      </div>

      <div className="w-full space-y-3">
        {EXAMPLES.map((ex, i) => (
          <button
            key={i}
            onClick={() => onSelect(ex.prompt)}
            className="w-full flex items-start gap-4 p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-left hover:border-[var(--accent)] hover:shadow-md transition-all group"
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <span className="text-2xl shrink-0">{ex.icon}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-medium text-[var(--fg)]">{ex.title}</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--surface-warm)] text-[var(--muted)]">
                  {ex.tag}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)] truncate group-hover:whitespace-normal group-hover:line-clamp-2">
                {ex.prompt}
              </p>
            </div>
            <span className="text-lg text-[var(--muted)] shrink-0">↵</span>
          </button>
        ))}
      </div>

      <div className="mt-8 flex items-center gap-4 text-xs text-[var(--muted)]">
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono text-[10px]">Enter</kbd>
          发送
        </span>
        <span className="flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono text-[10px]">Shift+Enter</kbd>
          换行
        </span>
      </div>
    </div>
  )
}
