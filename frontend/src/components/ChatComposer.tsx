import { useRef, useState, useCallback } from 'react'
import { cn } from '../lib/utils'

interface Props {
  streaming: boolean
  onSend: (text: string, files?: File[]) => void
  onStop: () => void
}

export function ChatComposer({ streaming, onSend, onStop }: Props) {
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [isDragOver, setIsDragOver] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleSend = useCallback(() => {
    const trimmed = text.trim()
    if ((!trimmed && files.length === 0) || streaming) return
    onSend(trimmed, files.length > 0 ? files : undefined)
    setText('')
    setFiles([])
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }, [text, files, streaming, onSend])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleInput = () => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    const dropped = Array.from(e.dataTransfer.files)
    if (dropped.length > 0) {
      setFiles((prev) => [...prev, ...dropped])
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : []
    if (selected.length > 0) {
      setFiles((prev) => [...prev, ...selected])
    }
    e.target.value = ''
  }

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  return (
    <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="max-w-3xl mx-auto px-4 py-3">
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {files.map((file, i) => (
              <div
                key={`${file.name}-${i}`}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-warm)] border border-[var(--border-soft)] text-xs text-[var(--fg-2)]"
              >
                <span className="truncate max-w-[200px]">{file.name}</span>
                <button
                  onClick={() => removeFile(i)}
                  className="text-[var(--muted)] hover:text-[var(--danger)] transition-colors"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            'flex items-end gap-2 rounded-2xl border bg-[var(--bg)] px-3 py-2 transition-colors',
            isDragOver
              ? 'border-[var(--accent)] bg-[var(--surface-warm)]'
              : 'border-[var(--border)] focus-within:border-[var(--accent)] focus-within:shadow-[var(--focus-ring)]'
          )}
        >
          <button
            onClick={() => fileInputRef.current?.click()}
            className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-warm)] transition-colors"
            title="添加附件"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
            </svg>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileSelect}
          />

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            placeholder="输入出差指令，或拖拽发票文件到此处..."
            rows={1}
            className="flex-1 bg-transparent resize-none outline-none text-sm text-[var(--fg)] placeholder:text-[var(--muted)] max-h-[200px] py-1.5"
            disabled={streaming}
          />

          {streaming ? (
            <button
              onClick={onStop}
              className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full bg-[var(--danger)] text-white hover:opacity-90 transition-opacity"
              title="停止"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="1"/>
              </svg>
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!text.trim() && files.length === 0}
              className={cn(
                'shrink-0 w-8 h-8 flex items-center justify-center rounded-full transition-colors',
                text.trim() || files.length > 0
                  ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                  : 'bg-[var(--border-soft)] text-[var(--muted)]'
              )}
              title="发送"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>
              </svg>
            </button>
          )}
        </div>

        <div className="mt-1.5 text-center">
          <span className="text-[11px] text-[var(--muted)]">
            Enter 发送 · Shift+Enter 换行
          </span>
        </div>
      </div>
    </div>
  )
}
