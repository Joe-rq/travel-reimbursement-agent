import { useEffect, useRef, useState, Fragment } from 'react'
import type { ChatMessage } from '../types'
import { UserMessage } from './UserMessage'
import { AssistantMessage } from './AssistantMessage'
import { ChatComposer } from './ChatComposer'
import { EmptyState } from './EmptyState'

interface Props {
  messages: ChatMessage[]
  streaming: boolean
  error: string | null
  onSend: (text: string, files?: File[]) => void
  onStop: () => void
}

export function ChatPane({ messages, streaming, error, onSend, onStop }: Props) {
  const logRef = useRef<HTMLDivElement>(null)
  const [scrolledFromBottom, setScrolledFromBottom] = useState(false)
  const pinnedToBottomRef = useRef(true)

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id

  useEffect(() => {
    const el = logRef.current
    if (!el) return
    if (pinnedToBottomRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, error])

  useEffect(() => {
    const el = logRef.current
    if (!el) return

    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight
      setScrolledFromBottom(distance > 120)
      pinnedToBottomRef.current = distance < 80
    }

    el.addEventListener('scroll', onScroll)
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const jumpToBottom = () => {
    const el = logRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    pinnedToBottomRef.current = true
    setScrolledFromBottom(false)
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-hidden relative">
        <div
          ref={logRef}
          className="h-full overflow-y-auto px-4 py-6 md:px-8"
        >
          {messages.length === 0 ? (
            <EmptyState onSelect={(text) => onSend(text)} />
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg) => (
                <Fragment key={msg.id}>
                  {msg.role === 'user' ? (
                    <UserMessage message={msg} />
                  ) : (
                    <AssistantMessage
                      message={msg}
                      streaming={streaming && msg.id === lastAssistantId}
                      isLast={msg.id === lastAssistantId}
                    />
                  )}
                </Fragment>
              ))}
              {error && (
                <div className="rounded-xl p-4 bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {scrolledFromBottom && (
          <button
            onClick={jumpToBottom}
            className="absolute bottom-4 right-6 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border)] shadow-md text-xs font-medium text-[var(--fg-2)] hover:bg-[var(--surface-warm)] transition-colors"
          >
            <span>↓</span>
            <span>最新</span>
          </button>
        )}
      </div>

      <ChatComposer
        streaming={streaming}
        onSend={onSend}
        onStop={onStop}
      />
    </div>
  )
}
