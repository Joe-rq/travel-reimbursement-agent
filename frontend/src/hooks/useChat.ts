import { useCallback, useRef, useState } from 'react'
import type { ChatMessage, Conversation, ToolCall, UseChatReturn } from '../types'
import { generateId } from '../lib/utils'
import {
  loadConversations,
  saveConversations,
  loadCurrentId,
  saveCurrentId,
  generateTitle,
  updateConversation,
} from '../lib/storage'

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
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations())
  const [currentId, setCurrentId] = useState<string | null>(() => {
    const saved = loadCurrentId()
    if (saved && loadConversations().some((c) => c.id === saved)) return saved
    return null
  })
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)
  const abortRef = useRef(false)

  const currentMessages = conversations.find((c) => c.id === currentId)?.messages || []

  const persist = (convs: Conversation[], activeId: string | null) => {
    saveConversations(convs)
    saveCurrentId(activeId)
  }

  const closeConnection = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }
  }, [])

  const createNewConversation = useCallback(() => {
    closeConnection()
    setStreaming(false)
    setError(null)
    const id = generateId()
    const conv: Conversation = {
      id,
      title: '新对话',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    }
    setConversations((prev) => {
      const next = [conv, ...prev]
      persist(next, id)
      return next
    })
    setCurrentId(id)
  }, [closeConnection])

  const switchConversation = useCallback(
    (id: string) => {
      closeConnection()
      setStreaming(false)
      setError(null)
      setCurrentId(id)
      saveCurrentId(id)
    },
    [closeConnection]
  )

  const deleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id)
        persist(next, currentId === id ? null : currentId)
        return next
      })
      if (currentId === id) {
        setCurrentId(null)
        saveCurrentId(null)
      }
    },
    [currentId]
  )

  const renameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => {
      const next = updateConversation(prev, id, (c) => ({ ...c, title }))
      persist(next, id)
      return next
    })
  }, [])

  const sendMessage = useCallback(
    (text: string, files?: File[]) => {
      if (!text.trim() && (!files || files.length === 0)) return

      abortRef.current = false
      setError(null)

      // Ensure we have a conversation
      let convId = currentId
      if (!convId) {
        convId = generateId()
        const conv: Conversation = {
          id: convId,
          title: generateTitle(text),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
        }
        setConversations((prev) => {
          const next = [conv, ...prev]
          persist(next, convId!)
          return next
        })
        setCurrentId(convId)
      }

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

      // Add user message
      setConversations((prev) => {
        const next = updateConversation(prev, convId!, (c) => ({
          ...c,
          messages: [...c.messages, userMsg],
          updatedAt: Date.now(),
          title: c.title === '新对话' ? generateTitle(text) : c.title,
        }))
        persist(next, convId!)
        return next
      })

      setStreaming(true)

      const sessionId = convId
      const url = new URL(apiUrl, window.location.origin)
      url.searchParams.set('sessionId', sessionId)

      const uploadFiles = async (): Promise<string[]> => {
        if (!files || files.length === 0) return []
        const uploaded: string[] = []
        for (const file of files) {
          const formData = new FormData()
          formData.append('file', file)
          const resp = await fetch('/api/upload', { method: 'POST', body: formData })
          if (!resp.ok) throw new Error(`上传失败: ${file.name}`)
          const data = await resp.json()
          uploaded.push(data.fileId)
        }
        return uploaded
      }

      const activeConvId = convId

      uploadFiles()
        .then((fileIds) =>
          fetch('/api/chat/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, message: text, files: fileIds }),
          })
        )
        .then((resp) => {
          if (!resp.ok) throw new Error('发送消息失败')

          const es = new EventSource(url.toString())
          eventSourceRef.current = es
          let currentAssistantId: string | null = null
          const toolCallsMap = new Map<string, ToolCall>()

          es.addEventListener('message', (event) => {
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
          })

          es.onerror = () => {
            es.close()
            setStreaming(false)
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
                setConversations((prev) => {
                  const next = updateConversation(prev, activeConvId, (c) => ({
                    ...c,
                    messages: [...c.messages, assistantMsg],
                    updatedAt: Date.now(),
                  }))
                  persist(next, activeConvId)
                  return next
                })
                break
              }

              case 'text_delta': {
                if (!currentAssistantId) return
                const aid = currentAssistantId
                setConversations((prev) => {
                  const next = updateConversation(prev, activeConvId, (c) => ({
                    ...c,
                    messages: c.messages.map((msg) => {
                      if (msg.id !== aid) return msg
                      return { ...msg, content: msg.content + (data.delta || '') }
                    }),
                    updatedAt: Date.now(),
                  }))
                  persist(next, activeConvId)
                  return next
                })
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
                const aid = currentAssistantId
                setConversations((prev) => {
                  const next = updateConversation(prev, activeConvId, (c) => ({
                    ...c,
                    messages: c.messages.map((msg) => {
                      if (msg.id !== aid) return msg
                      return { ...msg, toolCalls: [...(msg.toolCalls || []), toolCall] }
                    }),
                    updatedAt: Date.now(),
                  }))
                  persist(next, activeConvId)
                  return next
                })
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
                const aid = currentAssistantId
                setConversations((prev) => {
                  const next = updateConversation(prev, activeConvId, (c) => ({
                    ...c,
                    messages: c.messages.map((msg) => {
                      if (msg.id !== aid) return msg
                      return {
                        ...msg,
                        toolCalls: (msg.toolCalls || []).map((tc) =>
                          tc.id === toolId ? updated : tc
                        ),
                      }
                    }),
                    updatedAt: Date.now(),
                  }))
                  persist(next, activeConvId)
                  return next
                })
                break
              }

              case 'agent_end':
              case 'error': {
                es.close()
                setStreaming(false)
                if (data.type === 'error') setError(data.message || '发生错误')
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
    [apiUrl, currentId]
  )

  const stopGeneration = useCallback(() => {
    abortRef.current = true
    closeConnection()
    setStreaming(false)
  }, [closeConnection])

  return {
    messages: currentMessages,
    streaming,
    error,
    conversations,
    currentConversationId: currentId,
    sendMessage,
    stopGeneration,
    createNewConversation,
    switchConversation,
    deleteConversation,
    renameConversation,
  }
}
