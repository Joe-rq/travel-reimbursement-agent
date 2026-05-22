import { useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ChatMessage } from '../types'
import { ToolCard } from './ToolCard'
import { StatusPill } from './StatusPill'
import { ResultDownload } from './ResultDownload'
import { CompliancePanel } from './CompliancePanel'
import { TimelineCard } from './TimelineCard'
import { cn, formatDuration, relativeTime } from '../lib/utils'

interface Props {
  message: ChatMessage
  streaming: boolean
  isLast: boolean
}

export function AssistantMessage({ message, streaming, isLast }: Props) {
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set())

  const toggleTool = (id: string) => {
    setExpandedTools((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const hasToolCalls = message.toolCalls && message.toolCalls.length > 0
  const runningTools = message.toolCalls?.filter((t) => t.status === 'running') || []
  const completedTools = message.toolCalls?.filter((t) => t.status !== 'running') || []

  // Determine if this message has a result section
  const lastTool = message.toolCalls?.[message.toolCalls.length - 1]
  const hasResult = lastTool?.status === 'success' && lastTool.details

  return (
    <div className={cn('flex animate-fade-in-up', streaming && isLast && 'opacity-90')}>
      <div className="max-w-full">
        {/* Avatar + Role */}
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-6 h-6 rounded-full bg-[var(--surface-warm)] border border-[var(--border)] flex items-center justify-center text-sm">
            🤖
          </div>
          <span className="text-xs font-medium text-[var(--fg-2)]">报销单管家</span>
          {streaming && isLast && (
            <span className="flex items-center gap-1 text-[11px] text-[var(--accent)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
              思考中
            </span>
          )}
          <time className="text-[11px] text-[var(--muted)] ml-auto">
            {relativeTime(message.timestamp)}
          </time>
        </div>

        {/* Content */}
        {message.content && (
          <div className="pl-8">
            <div className="prose-block text-sm text-[var(--fg)] leading-relaxed [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5 [&_h1]:text-base [&_h1]:font-semibold [&_h1]:mt-3 [&_h1]:mb-1 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-3 [&_h2]:mb-1 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-2 [&_h3]:mb-1 [&_code]:bg-[var(--surface-warm)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_code]:text-[var(--accent)] [&_pre]:bg-[var(--surface-warm)] [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_strong]:font-semibold">
              <Markdown remarkPlugins={[remarkGfm]}>{message.content}</Markdown>
            </div>
          </div>
        )}

        {/* Running tools indicator */}
        {runningTools.length > 0 && (
          <div className="pl-8 mt-2">
            {runningTools.map((tool) => (
              <StatusPill key={tool.id} label={tool.label} status="running" />
            ))}
          </div>
        )}

        {/* Tool Cards */}
        {hasToolCalls && (
          <div className="pl-8 mt-2 space-y-2">
            {completedTools.map((tool) => (
              <ToolCard
                key={tool.id}
                tool={tool}
                expanded={expandedTools.has(tool.id)}
                onToggle={() => toggleTool(tool.id)}
              />
            ))}
          </div>
        )}

        {/* Tool-specific result cards */}
        {hasResult && lastTool && (
          <div className="pl-8 mt-3">
            {renderToolResult(lastTool)}
          </div>
        )}

        {/* Completion footer */}
        {!streaming && isLast && message.toolCalls && message.toolCalls.length > 0 && (
          <div className="pl-8 mt-2 flex items-center gap-2 text-[11px] text-[var(--muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" />
            <span>已完成</span>
            {message.toolCalls.some((t) => t.endedAt) && (
              <span>
                · 总耗时{' '}
                {formatDuration(
                  Math.max(...message.toolCalls
                    .filter((t) => t.endedAt)
                    .map((t) => t.endedAt! - t.startedAt)
                  )
                )}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function renderToolResult(tool: any) {
  switch (tool.name) {
    case 'solveTimeline':
      if (tool.details?.uiCards || tool.details?.virtualTrips) {
        return <TimelineCard data={tool.details} />
      }
      break
    case 'auditCompliance':
      if (tool.details?.issues) {
        return <CompliancePanel issues={tool.details.issues} />
      }
      break
    case 'generateDeliverables':
      if (tool.details?.guideCardPath || tool.details?.pdfLayoutPath) {
        return <ResultDownload data={tool.details} />
      }
      break
  }
  return null
}
