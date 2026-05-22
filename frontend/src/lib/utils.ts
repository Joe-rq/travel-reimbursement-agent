export function cn(...classes: Array<string | false | undefined | null>) {
  return classes.filter(Boolean).join(' ')
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function formatDuration(ms: number): string {
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)}s`
  const m = Math.floor(s / 60)
  const rem = Math.floor(s - m * 60)
  return `${m}m ${rem.toString().padStart(2, '0')}s`
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 11)
}

export function relativeTime(ts: number): string {
  const diff = Date.now() - ts
  const min = 60_000
  const hr = 60 * min
  const day = 24 * hr
  if (diff < min) return '刚刚'
  if (diff < hr) return `${Math.floor(diff / min)}分钟前`
  if (diff < day) return `${Math.floor(diff / hr)}小时前`
  return new Date(ts).toLocaleDateString('zh-CN')
}
