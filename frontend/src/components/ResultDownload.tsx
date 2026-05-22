interface Props {
  data: {
    guideCardPath?: string
    pdfLayoutPath?: string
    declarationPaths?: string[]
  }
}

function toDownloadUrl(filePath: string) {
  return `/api/download?path=${encodeURIComponent(filePath)}`
}

export function ResultDownload({ data }: Props) {
  const hasGuide = data.guideCardPath && data.guideCardPath !== '未生成'
  const hasPdf = data.pdfLayoutPath && data.pdfLayoutPath !== '未生成'

  if (!hasGuide && !hasPdf && !data.declarationPaths?.length) {
    return null
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--border-soft)]">
        <h3 className="text-sm font-semibold text-[var(--fg)]">成果包下载</h3>
      </div>
      <div className="p-4 grid gap-2">
        {hasGuide && (
          <DownloadButton
            label="填报指南对照表"
            sublabel=".md"
            path={toDownloadUrl(data.guideCardPath!)}
            icon="📝"
          />
        )}
        {hasPdf && (
          <DownloadButton
            label="A4 拼接发票 PDF"
            sublabel=".pdf"
            path={toDownloadUrl(data.pdfLayoutPath!)}
            icon="📄"
          />
        )}
        {data.declarationPaths?.map((p) => (
          <DownloadButton
            key={p}
            label={p.includes('降级') ? '自愿降级二等座差额声明书' : '多项目连转派遣差旅合规声明书'}
            sublabel=".txt"
            path={toDownloadUrl(p)}
            icon="✍️"
          />
        ))}
      </div>
    </div>
  )
}

function DownloadButton({
  label,
  sublabel,
  path,
  icon,
}: {
  label: string
  sublabel: string
  path: string
  icon: string
}) {
  return (
    <a
      href={path}
      download
      className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] hover:bg-[var(--surface-warm)] transition-colors group"
    >
      <span className="text-lg">{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="text-sm text-[var(--fg)] truncate">{label}</div>
        <div className="text-[11px] text-[var(--muted)]">{sublabel}</div>
      </div>
      <span className="text-[var(--muted)] group-hover:text-[var(--accent)] transition-colors">
        <DownloadIcon />
      </span>
    </a>
  )
}

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  )
}
