interface AuditIssue {
  severity: 'ERROR' | 'WARNING' | 'INFO'
  message: string
  rule?: string
  file?: string
  suggestion?: string
}

interface Props {
  issues: AuditIssue[]
}

export function CompliancePanel({ issues }: Props) {
  const errorCount = issues.filter((i) => i.severity === 'ERROR').length
  const warnCount = issues.filter((i) => i.severity === 'WARNING').length
  const infoCount = issues.filter((i) => i.severity === 'INFO').length

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--border-soft)] flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--fg)]">合规审计报告</h3>
        <div className="flex items-center gap-3 text-xs">
          {errorCount > 0 && (
            <span className="text-[var(--danger)]">
              错误 {errorCount}
            </span>
          )}
          {warnCount > 0 && (
            <span className="text-[var(--warn)]">
              警告 {warnCount}
            </span>
          )}
          {infoCount > 0 && (
            <span className="text-[var(--muted)]">
              提示 {infoCount}
            </span>
          )}
          {errorCount === 0 && warnCount === 0 && infoCount === 0 && (
            <span className="text-[var(--success)]">全部合规</span>
          )}
        </div>
      </div>

      <div className="divide-y divide-[var(--border-soft)]">
        {issues.map((issue, i) => (
          <IssueItem key={i} issue={issue} />
        ))}
      </div>
    </div>
  )
}

function IssueItem({ issue }: { issue: AuditIssue }) {
  const configs = {
    ERROR: {
      icon: '🔴',
      border: 'border-l-[var(--danger)]',
      bg: 'bg-red-50',
      label: '错误',
    },
    WARNING: {
      icon: '🟡',
      border: 'border-l-[var(--warn)]',
      bg: 'bg-amber-50',
      label: '警告',
    },
    INFO: {
      icon: '🟢',
      border: 'border-l-[var(--success)]',
      bg: 'bg-green-50',
      label: '提示',
    },
  }

  const config = configs[issue.severity]

  return (
    <div className={`px-4 py-3 border-l-[3px] ${config.border} ${config.bg}`}>
      <div className="flex items-start gap-2">
        <span className="text-sm shrink-0">{config.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
              issue.severity === 'ERROR' ? 'bg-red-100 text-red-700' :
              issue.severity === 'WARNING' ? 'bg-amber-100 text-amber-700' :
              'bg-green-100 text-green-700'
            }`}>
              {config.label}
            </span>
            {issue.rule && (
              <span className="text-[10px] text-[var(--muted)] font-mono">
                {issue.rule}
              </span>
            )}
          </div>
          <p className="text-sm text-[var(--fg)]">{issue.message}</p>
          {issue.file && (
            <p className="text-[11px] text-[var(--muted)] mt-1 font-mono">
              {issue.file}
            </p>
          )}
          {issue.suggestion && (
            <p className="text-[11px] text-[var(--accent)] mt-1">
              建议: {issue.suggestion}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
