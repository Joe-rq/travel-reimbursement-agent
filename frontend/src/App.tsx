import { useChat } from './hooks/useChat'
import { ChatPane } from './components/ChatPane'

export default function App() {
  const { messages, streaming, error, sendMessage, stopGeneration } = useChat('/api/chat/stream')

  return (
    <div className="flex flex-col h-screen bg-[var(--bg)]">
      <header className="flex items-center justify-between px-6 h-12 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-lg">💼</span>
          <h1 className="text-sm font-semibold text-[var(--fg)]">差旅发票智能管家</h1>
        </div>
        <div className="text-xs text-[var(--muted)]">v1.0</div>
      </header>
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
  )
}
