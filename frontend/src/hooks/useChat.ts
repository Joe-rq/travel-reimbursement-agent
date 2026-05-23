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
    const conv: Conversation = { id, title: '新对话', createdAt: Date.now(), updatedAt: Date.now(), messages: [] }
    setConversations((prev) => {
      const next = [conv, ...prev]
      persist(next, id)
      return next
    })
    setCurrentId(id)
  }, [closeConnection])

  const switchConversation = useCallback((id: string) => {
    closeConnection()
    setStreaming(false)
    setError(null)
    setCurrentId(id)
    saveCurrentId(id)
  }, [closeConnection])

  const deleteConversation = useCallback((id: string) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id)
      persist(next, currentId === id ? null : currentId)
      return next
    })
    if (currentId === id) {
      setCurrentId(null)
      saveCurrentId(null)
    }
  }, [currentId])

  const renameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => {
      const next = updateConversation(prev, id, (c) => ({ ...c, title }))
      persist(next, id)
      return next
    })
  }, [])

  const sendMessage = useCallback((text: string, files?: File[]) => {
    if (!text.trim() && (!files || files.length === 0)) return

    abortRef.current = false
    setError(null)
    closeConnection()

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
      attachments: files?.map((f) => ({ id: generateId(), name: f.name, size: f.size, type: f.type })),
    }

    const capturedConvId = convId

    setConversations((prev) => {
      const next = updateConversation(prev, capturedConvId, (c) => ({
        ...c,
        messages: [...c.messages, userMsg],
        updatedAt: Date.now(),
        title: c.title === '新对话' ? generateTitle(text) : c.title,
      }))
      persist(next, capturedConvId)
      return next
    })

    setStreaming(true)

    // Build SSE URL
    const sseUrl = new URL(apiUrl, window.location.origin)
    sseUrl.searchParams.set('sessionId', capturedConvId)

    // SSE event handler state
    let currentAssistantId: string | null = null
    const toolCallsMap = new Map<string, ToolCall>()

    // --- Helper: update conversation in state + localStorage ---
    function updateConvs(updater: (c: Conversation) => Conversation) {
      setConversations((prev) => {
        const next = updateConversation(prev, capturedConvId, updater)
        persist(next, capturedConvId)
        return next
      })
    }

    // --- SSE event handler ---
    function onSSEEvent(data: any) {
      switch (data.type) {
        case 'agent_start': {
          currentAssistantId = generateId()
          const msg: ChatMessage = { id: currentAssistantId, role: 'assistant', content: '', timestamp: Date.now(), toolCalls: [] }
          updateConvs((c) => ({ ...c, messages: [...c.messages, msg], updatedAt: Date.now() }))
          break
        }
        case 'text_delta': {
          if (!currentAssistantId) {
            currentAssistantId = generateId()
            const msg: ChatMessage = { id: currentAssistantId, role: 'assistant', content: '', timestamp: Date.now(), toolCalls: [] }
            updateConvs((c) => ({ ...c, messages: [...c.messages, msg], updatedAt: Date.now() }))
          }
          const aid = currentAssistantId
          updateConvs((c) => ({
            ...c,
            messages: c.messages.map((m) => m.id === aid ? { ...m, content: m.content + (data.delta || '') } : m),
            updatedAt: Date.now(),
          }))
          break
        }
        case 'tool_start': {
          if (!currentAssistantId) {
            currentAssistantId = generateId()
            const msg: ChatMessage = { id: currentAssistantId, role: 'assistant', content: '', timestamp: Date.now(), toolCalls: [] }
            updateConvs((c) => ({ ...c, messages: [...c.messages, msg], updatedAt: Date.now() }))
          }
          const tc: ToolCall = {
            id: data.toolCallId || generateId(),
            name: data.toolName || '',
            label: TOOL_LABELS[data.toolName || ''] || data.toolName || '工具调用',
            status: 'running',
            startedAt: Date.now(),
          }
          toolCallsMap.set(tc.id, tc)
          const aid = currentAssistantId
          updateConvs((c) => ({
            ...c,
            messages: c.messages.map((m) => m.id === aid ? { ...m, toolCalls: [...(m.toolCalls || []), tc] } : m),
            updatedAt: Date.now(),
          }))
          break
        }
        case 'tool_end': {
          const tid = data.toolCallId
          if (!tid) return
          const existing = toolCallsMap.get(tid)
          if (!existing) return
          const updated: ToolCall = { ...existing, status: data.isError ? 'error' : 'success', endedAt: Date.now(), durationMs: data.duration_ms, details: data.result?.details }
          toolCallsMap.set(tid, updated)
          const aid = currentAssistantId
          updateConvs((c) => ({
            ...c,
            messages: c.messages.map((m) => m.id === aid ? { ...m, toolCalls: (m.toolCalls || []).map((t) => t.id === tid ? updated : t) } : m),
            updatedAt: Date.now(),
          }))
          break
        }
        case 'agent_end':
        case 'error': {
          closeConnection()
          setStreaming(false)
          if (data.type === 'error') setError(data.message || '发生错误')
          break
        }
      }
    }

    // 1. Open SSE connection
    const es = new EventSource(sseUrl.toString())
    eventSourceRef.current = es

    es.addEventListener('message', (ev: MessageEvent) => {
      if (abortRef.current) { es.close(); return }
      try {
        const data = JSON.parse(ev.data)
        onSSEEvent(data)
      } catch { /* ignore */ }
    })

    es.onerror = () => { es.close(); setStreaming(false) }

    // 2. Upload files then send message
    const doUpload = async (): Promise<string[]> => {
      if (!files || files.length === 0) return []
      const ids: string[] = []
      for (const file of files) {
        const fd = new FormData()
        fd.append('file', file)
        const resp = await fetch('/api/upload', { method: 'POST', body: fd })
        if (!resp.ok) throw new Error('上传失败: ' + file.name)
        const d = await resp.json()
        ids.push(d.fileId)
      }
      return ids
    }

    doUpload()
      .then((fileIds) => fetch('/api/chat/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: capturedConvId, message: text, files: fileIds }),
      }))
      .then((resp) => { if (!resp.ok) throw new Error('发送消息失败') })
      .catch((err) => { setError(err instanceof Error ? err.message : '未知错误'); setStreaming(false) })
  }, [apiUrl, currentId, closeConnection])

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
