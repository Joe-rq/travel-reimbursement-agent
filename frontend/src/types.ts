export type MessageRole = 'user' | 'assistant' | 'system'

export interface FileAttachment {
  id: string
  name: string
  size: number
  type: string
}

export type ToolStatus = 'running' | 'success' | 'error'

export interface ToolCall {
  id: string
  name: string
  label: string
  status: ToolStatus
  startedAt: number
  endedAt?: number
  details?: any
}

export interface ChatMessage {
  id: string
  role: MessageRole
  content: string
  timestamp: number
  attachments?: FileAttachment[]
  toolCalls?: ToolCall[]
}

export interface UseChatReturn {
  messages: ChatMessage[]
  streaming: boolean
  error: string | null
  sendMessage: (text: string, files?: File[]) => void
  stopGeneration: () => void
}

export interface AgentEvent {
  type: string
  [key: string]: any
}
