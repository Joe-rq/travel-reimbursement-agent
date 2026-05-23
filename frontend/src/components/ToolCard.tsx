import type { ToolCall } from '../types'
import { cn, formatDuration } from '../lib/utils'

interface Props {
  tool: ToolCall
  expanded: boolean
  onToggle: () => void
}

const STATUS_CONFIG = {
  running: { border: 'border-l-[var(--accent)]', bg: 'bg-[var(--surface)]', dot: 'bg-[var(--accent)]', text: 'text-[var(--accent)]' },
  success: { border: 'border-l-[var(--success)]', bg: 'bg-[var(--surface)]', dot: 'bg-[var(--success)]', text: 'text-[var(--success)]' },
  error: { border: 'border-l-[var(--danger)]', bg: 'bg-red-50', dot: 'bg-[var(--danger)]', text: 'text-[var(--danger)]' },
}

export function ToolCard({ tool, expanded, onToggle }: Props) {
  const config = STATUS_CONFIG[tool.status]
  const duration = tool.durationMs ?? (tool.endedAt ? tool.endedAt - tool.startedAt : null)

  return (
    <div
      className={cn(
        'rounded-xl border border-[var(--border)] border-l-[3px] overflow-hidden transition-shadow hover:shadow-sm',
        config.border,
        config.bg,
        tool.status === 'running' && 'tool-running'
      )}
    >
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
      >
        <span className={cn('w-2 h-2 rounded-full shrink-0', config.dot)} />
        <span className="text-sm font-medium text-[var(--fg)]">{tool.label}</span>
        <span className={cn('text-xs ml-auto', config.text)}>
          {tool.status === 'running' ? '执行中...' : tool.status === 'error' ? '失败' : '完成'}
        </span>
        {duration && (
          <span className="text-[11px] text-[var(--muted)]">
            {formatDuration(duration)}
          </span>
        )}
        <ChevronIcon expanded={expanded} />
      </button>

      {expanded && tool.details && (
        <div className="px-4 pb-3 border-t border-[var(--border-soft)]">
          <ToolDetails toolName={tool.name} details={tool.details} />
        </div>
      )}
    </div>
  )
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className={cn(
        'text-[var(--muted)] transition-transform shrink-0',
        expanded && 'rotate-90'
      )}
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

function ToolDetails({ toolName, details }: { toolName: string; details: any }) {
  switch (toolName) {
    case 'scanInbox':
      return <ScanDetails details={details} />
    case 'extractInvoices':
      return <OcrDetails details={details} />
    case 'solveTimeline':
      return <TimelineDetails details={details} />
    case 'auditCompliance':
      return <AuditDetails details={details} />
    default:
      return <pre className="text-xs text-[var(--fg-2)] overflow-x-auto mt-2">{JSON.stringify(details, null, 2)}</pre>
  }
}

function ScanDetails({ details }: { details: any }) {
  const files = details.uniqueFiles || []
  const duplicates = details.duplicates || []
  return (
    <div className="mt-2 space-y-2 text-sm">
      <div className="flex gap-4 text-xs text-[var(--muted)]">
        <span>唯一文件: {files.length}</span>
        <span>重复组: {duplicates.length}</span>
        <span>警告: {(details.warnings || []).length}</span>
      </div>
      {files.length > 0 && (
        <div className="max-h-40 overflow-y-auto space-y-1">
          {files.map((f: string, i: number) => (
            <div key={i} className="text-xs text-[var(--fg-2)] truncate font-mono bg-[var(--bg)] px-2 py-1 rounded">
              {f}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function OcrDetails({ details }: { details: any }) {
  const records = details.records || []
  const errors = details.errors || []
  return (
    <div className="mt-2">
      <div className="flex gap-4 text-xs text-[var(--muted)] mb-2">
        <span>提取记录: {details.successCount || records.length}</span>
        <span>失败: {details.failCount || errors.length}</span>
      </div>
      {records.length > 0 && (
        <div className="grid gap-2">
          {records.map((r: any, i: number) => (
            <div key={i} className="flex items-center gap-3 p-2 rounded-lg bg-[var(--bg)] text-xs">
              <span className="px-1.5 py-0.5 rounded bg-[var(--surface-warm)] font-medium">{r.category}</span>
              <span className="text-[var(--fg)]">{r.origin} → {r.destination}</span>
              <span className="text-[var(--muted)] ml-auto">¥{r.amount}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function TimelineDetails({ details }: { details: any }) {
  const uiCards = details.uiCards || []
  return (
    <div className="mt-2 text-sm">
      <div className="text-xs text-[var(--muted)] mb-2">
        生成 {uiCards.length} 条系统录入记录
      </div>
      {details.globalRemarks && (
        <div className="text-xs text-[var(--fg-2)] mb-2">
          备注: {details.globalRemarks}
        </div>
      )}
    </div>
  )
}

function AuditDetails({ details }: { details: any }) {
  const issues = details.issues || []
  const errorCount = issues.filter((i: any) => i.severity === 'ERROR').length
  const warnCount = issues.filter((i: any) => i.severity === 'WARNING').length
  return (
    <div className="mt-2 text-sm">
      <div className="flex gap-4 text-xs mb-2">
        {errorCount > 0 && <span className="text-[var(--danger)]">ERROR: {errorCount}</span>}
        {warnCount > 0 && <span className="text-[var(--warn)]">WARN: {warnCount}</span>}
        {errorCount === 0 && warnCount === 0 && <span className="text-[var(--success)]">全部合规</span>}
      </div>
    </div>
  )
}
