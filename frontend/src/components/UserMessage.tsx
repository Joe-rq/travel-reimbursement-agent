import type { ChatMessage } from '../types'
import { formatBytes, relativeTime } from '../lib/utils'

interface Props {
  message: ChatMessage
}

export function UserMessage({ message }: Props) {
  return (
    <div className="flex justify-end animate-fade-in-up">
      <div className="max-w-[85%] md:max-w-[75%]">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2 justify-end">
            {message.attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg-2)]"
              >
                <FileIcon />
                <span className="truncate max-w-[180px]">{att.name}</span>
                <span className="text-[var(--muted)]">{formatBytes(att.size)}</span>
              </div>
            ))}
          </div>
        )}

        {message.content && (
          <div className="flex justify-end">
            <div className="px-4 py-2.5 rounded-2xl rounded-tr-sm bg-[var(--accent)] text-[var(--accent-on)] text-sm leading-relaxed">
              {message.content}
            </div>
          </div>
        )}

        <div className="flex justify-end mt-1 mr-1">
          <time className="text-[11px] text-[var(--muted)]">
            {relativeTime(message.timestamp)}
          </time>
        </div>
      </div>
    </div>
  )
}

function FileIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  )
}
