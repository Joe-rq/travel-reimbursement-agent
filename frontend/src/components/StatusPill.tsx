import { cn } from '../lib/utils'

interface Props {
  label: string
  status: 'running' | 'success' | 'error' | 'waiting'
  detail?: string
}

export function StatusPill({ label, status, detail }: Props) {
  const configs = {
    running: {
      dot: 'bg-[var(--accent)]',
      text: 'text-[var(--accent)]',
      bg: 'bg-[var(--surface-warm)]',
      animate: true,
    },
    success: {
      dot: 'bg-[var(--success)]',
      text: 'text-[var(--success)]',
      bg: 'bg-green-50',
      animate: false,
    },
    error: {
      dot: 'bg-[var(--danger)]',
      text: 'text-[var(--danger)]',
      bg: 'bg-red-50',
      animate: false,
    },
    waiting: {
      dot: 'bg-[var(--muted)]',
      text: 'text-[var(--muted)]',
      bg: 'bg-[var(--surface)]',
      animate: false,
    },
  }

  const config = configs[status]

  return (
    <div className={cn('inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs', config.bg)}>
      <span className={cn('w-1.5 h-1.5 rounded-full', config.dot, config.animate && 'animate-pulse')} />
      <span className={cn('font-medium', config.text)}>{label}</span>
      {detail && <span className="text-[var(--muted)]">{detail}</span>}
    </div>
  )
}
