import { useState } from 'react'
import { useChat } from './hooks/useChat'
import { ChatPane } from './components/ChatPane'
import { ConversationSidebar } from './components/ConversationSidebar'

export default function App() {
  const {
    messages,
    streaming,
    error,
    conversations,
    currentConversationId,
    sendMessage,
    stopGeneration,
    createNewConversation,
    switchConversation,
    deleteConversation,
    renameConversation,
  } = useChat('/api/chat/stream')

  const [sidebarOpen, setSidebarOpen] = useState(true)

  return (
    <div className="flex flex-col h-screen bg-[var(--bg)]">
      <header className="flex items-center gap-3 px-4 h-12 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-warm)] transition-colors"
          title={sidebarOpen ? '收起侧栏' : '展开侧栏'}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="15" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <span className="text-lg">💼</span>
        <h1 className="text-sm font-semibold text-[var(--fg)]">差旅发票智能管家</h1>
        <div className="text-xs text-[var(--muted)] ml-auto">v1.0</div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <ConversationSidebar
          conversations={conversations}
          currentId={currentConversationId}
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen(!sidebarOpen)}
          onNew={createNewConversation}
          onSelect={switchConversation}
          onDelete={deleteConversation}
          onRename={renameConversation}
        />
        <main className="flex-1 overflow-hidden">
          <ChatPane
            messages={messages}
            streaming={streaming}
            error={error}
            onSend={sendMessage}
            onStop={stopGeneration}
          />
        </main>
      </div>
    </div>
  )
}
