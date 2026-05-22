import { useState } from 'react'
import type { Conversation } from '../types'
import { cn, relativeTime } from '../lib/utils'

interface Props {
  conversations: Conversation[]
  currentId: string | null
  isOpen: boolean
  onToggle: () => void
  onNew: () => void
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onRename: (id: string, title: string) => void
}

export function ConversationSidebar({
  conversations,
  currentId,
  isOpen,
  onToggle,
  onNew,
  onSelect,
  onDelete,
  onRename,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')

  const startRename = (id: string, title: string) => {
    setEditingId(id)
    setEditDraft(title)
  }

  const commitRename = () => {
    if (editingId && editDraft.trim()) {
      onRename(editingId, editDraft.trim())
    }
    setEditingId(null)
  }

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/20 z-20 md:hidden"
          onClick={onToggle}
        />
      )}

      <aside
        className={cn(
          'flex flex-col bg-[var(--surface)] border-r border-[var(--border)] transition-all duration-[var(--motion-base)] z-30',
          'fixed md:relative h-full',
          isOpen ? 'w-72 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 h-12 border-b border-[var(--border-soft)] shrink-0">
          <span className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">
            对话历史
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={onNew}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-warm)] transition-colors"
              title="新建对话"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
            <button
              onClick={onToggle}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-warm)] transition-colors"
              title="收起侧栏"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          </div>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto py-2">
          {conversations.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--muted)]">
              暂无对话记录
            </div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={cn(
                  'group mx-2 mb-0.5 rounded-xl px-3 py-2.5 cursor-pointer transition-colors',
                  conv.id === currentId
                    ? 'bg-[var(--surface-warm)] border border-[var(--border)]'
                    : 'hover:bg-[var(--bg)] border border-transparent'
                )}
                onClick={() => {
                  if (editingId !== conv.id) onSelect(conv.id)
                }}
              >
                {editingId === conv.id ? (
                  <input
                    autoFocus
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename()
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                    className="w-full bg-transparent text-sm text-[var(--fg)] outline-none border-b border-[var(--accent)]"
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-[var(--fg)] truncate">{conv.title}</div>
                      <div className="text-[11px] text-[var(--muted)] mt-0.5">
                        {conv.messages.length} 条消息 · {relativeTime(conv.updatedAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          startRename(conv.id, conv.title)
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--bg)]"
                        title="重命名"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        </svg>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          if (confirm('确定删除这个对话？')) onDelete(conv.id)
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--bg)]"
                        title="删除"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </>
  )
}
