import type { Conversation } from '../types'

const CONVERSATIONS_KEY = 'reimb_conversations'
const CURRENT_ID_KEY = 'reimb_current_id'

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveConversations(conversations: Conversation[]) {
  localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations))
}

export function loadCurrentId(): string | null {
  return localStorage.getItem(CURRENT_ID_KEY)
}

export function saveCurrentId(id: string | null) {
  if (id) localStorage.setItem(CURRENT_ID_KEY, id)
  else localStorage.removeItem(CURRENT_ID_KEY)
}

export function generateTitle(message: string): string {
  const trimmed = message.trim()
  if (trimmed.length <= 30) return trimmed
  return trimmed.slice(0, 30) + '...'
}

export function updateConversation(
  conversations: Conversation[],
  id: string,
  updater: (c: Conversation) => Conversation
): Conversation[] {
  return conversations.map((c) => (c.id === id ? updater(c) : c))
}
