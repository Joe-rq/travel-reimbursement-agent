import { useCallback, useRef, useState } from 'react'
import type { ChatMessage, ToolCall, UseChatReturn } from '../types'
import { generateId } from '../lib/utils'

const TOOL_LABELS: Record<string, string> = {
  scanInbox: '📂 文件扫描审计',
  extractInvoices: '🔍 发票 OCR 解析',
  solveTimeline: '🗓️ 行程时序校准',
  auditCompliance: '⚖️ 报销合规审计',
  processScreenshots: '👁️ 审批截图视觉分类',
  generateDeliverables: '📦 成果包输出生成',
  resetSession: '🔄 重置会话',
}

export function useChat(apiUrl: string): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)
  const abortRef = useRef(false)

  const closeConnection = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }
  }, [])

  const sendMessage = useCallback(
    (text: string, files?: File[]) => {
      if (!text.trim() && (!files || files.length === 0)) return

      abortRef.current = false
      setError(null)

      const userMsg: ChatMessage = {
        id: generateId(),
        role: 'user',
        content: text,
        timestamp: Date.now(),
        attachments: files?.map((f) => ({
          id: generateId(),
          name: f.name,
          size: f.size,
          type: f.type,
        })),
      }

      setMessages((prev) => [...prev, userMsg])
      setStreaming(true)

      const sessionId = generateId()
      const url = new URL(apiUrl, window.location.origin)
      url.searchParams.set('sessionId', sessionId)

      // Upload files first if any
      const uploadFiles = async (): Promise<string[]> => {
        if (!files || files.length === 0) return []
        const uploaded: string[] = []
        for (const file of files) {
          const formData = new FormData()
          formData.append('file', file)
          const resp = await fetch('/api/upload', {
            method: 'POST',
            body: formData,
          })
          if (!resp.ok) throw new Error(`上传失败: ${file.name}`)
          const data = await resp.json()
          uploaded.push(data.fileId)
        }
        return uploaded
      }

      uploadFiles()
        .then((fileIds) => {
          return fetch('/api/chat/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId,
              message: text,
              files: fileIds,
            }),
          })
        })
        .then((resp) => {
          if (!resp.ok) throw new Error('发送消息失败')

          const es = new EventSource(url.toString())
          eventSourceRef.current = es
          let currentAssistantId: string | null = null
          const toolCallsMap = new Map<string, ToolCall>()

          es.onmessage = (event) => {
            if (abortRef.current) {
              es.close()
              return
            }
            try {
              const data = JSON.parse(event.data)
              handleEvent(data)
            } catch {
              // Ignore parse errors
            }
          }

          es.onerror = () => {
            es.close()
            setStreaming(false)
            setError('连接中断')
          }

          function handleEvent(data: any) {
            switch (data.type) {
              case 'agent_start': {
                currentAssistantId = generateId()
                const assistantMsg: ChatMessage = {
                  id: currentAssistantId,
                  role: 'assistant',
                  content: '',
                  timestamp: Date.now(),
                  toolCalls: [],
                }
                setMessages((prev) => [...prev, assistantMsg])
                break
              }

              case 'text_delta': {
                if (!currentAssistantId) return
                setMessages((prev) =>
                  prev.map((msg) => {
                    if (msg.id !== currentAssistantId) return msg
                    return {
                      ...msg,
                      content: msg.content + (data.delta || ''),
                    }
                  })
                )
                break
              }

              case 'tool_start': {
                if (!currentAssistantId) return
                const toolCall: ToolCall = {
                  id: data.toolCallId || generateId(),
                  name: data.toolName || '',
                  label: TOOL_LABELS[data.toolName || ''] || data.toolName || '工具调用',
                  status: 'running',
                  startedAt: Date.now(),
                }
                toolCallsMap.set(toolCall.id, toolCall)
                setMessages((prev) =>
                  prev.map((msg) => {
                    if (msg.id !== currentAssistantId) return msg
                    return {
                      ...msg,
                      toolCalls: [...(msg.toolCalls || []), toolCall],
                    }
                  })
                )
                break
              }

              case 'tool_end': {
                const toolId = data.toolCallId
                if (!toolId) return
                const existing = toolCallsMap.get(toolId)
                if (!existing) return
                const updated: ToolCall = {
                  ...existing,
                  status: data.isError ? 'error' : 'success',
                  endedAt: Date.now(),
                  details: data.result?.details,
                }
                toolCallsMap.set(toolId, updated)
                setMessages((prev) =>
                  prev.map((msg) => {
                    if (msg.role !== 'assistant') return msg
                    return {
                      ...msg,
                      toolCalls: (msg.toolCalls || []).map((tc) =>
                        tc.id === toolId ? updated : tc
                      ),
                    }
                  })
                )
                break
              }

              case 'agent_end':
              case 'error': {
                es.close()
                setStreaming(false)
                if (data.type === 'error') {
                  setError(data.message || '发生错误')
                }
                break
              }
            }
          }
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : '未知错误')
          setStreaming(false)
        })
    },
    [apiUrl]
  )

  const stopGeneration = useCallback(() => {
    abortRef.current = true
    closeConnection()
    setStreaming(false)
  }, [closeConnection])

  return {
    messages,
    streaming,
    error,
    sendMessage,
    stopGeneration,
  }
}
