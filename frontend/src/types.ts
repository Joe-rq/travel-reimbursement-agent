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
  durationMs?: number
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

export interface Conversation {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
}

export interface UseChatReturn {
  messages: ChatMessage[]
  streaming: boolean
  error: string | null
  conversations: Conversation[]
  currentConversationId: string | null
  sendMessage: (text: string, files?: File[]) => void
  stopGeneration: () => void
  createNewConversation: () => void
  switchConversation: (id: string) => void
  deleteConversation: (id: string) => void
  renameConversation: (id: string, title: string) => void
}

export interface AgentEvent {
  type: string
  [key: string]: any
}
