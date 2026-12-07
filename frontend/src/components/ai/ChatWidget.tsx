import { useEffect, useRef, useState } from 'react'
import { Bot, MessageCircle, Send, Sparkles, X } from 'lucide-react'
import { apiClient } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import styles from './ChatWidget.module.css'

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

const WELCOME: ChatMessage = {
  role: 'assistant',
  content:
    "Hi! 👋 I'm your Sample Racking assistant. Ask me how to use the app — registering samples, testing, aging, reports — or anything else. How can I help?",
}

const SUGGESTIONS = [
  'How do I register a new sample?',
  'What does "Released to Production" mean?',
  'How does the 90-day aging work?',
]

export function ChatWidget() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const thread = [WELCOME, ...messages]

  useEffect(() => {
    if (open) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
      inputRef.current?.focus()
    }
  }, [thread.length, open, sending])

  async function send(text: string) {
    const content = text.trim()
    if (!content || sending) return
    const next = [...messages, { role: 'user' as const, content }]
    setMessages(next)
    setInput('')
    setSending(true)
    try {
      const res = await apiClient.post<{ reply: string; configured: boolean }>('/ai/chat', {
        messages: next.map((m) => ({ role: m.role, content: m.content })),
      })
      setMessages([...next, { role: 'assistant', content: res.data.reply }])
    } catch {
      setMessages([
        ...next,
        {
          role: 'assistant',
          content: 'Sorry, I had trouble answering just now. Please try again in a moment.',
        },
      ])
    } finally {
      setSending(false)
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send(input)
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          className={styles.launcher}
          onClick={() => setOpen(true)}
          aria-label="Open AI assistant"
        >
          <MessageCircle size={22} />
          <span className={styles.launcherPing} aria-hidden />
        </button>
      )}

      {open && (
        <div className={styles.panel} role="dialog" aria-label="AI assistant">
          <header className={styles.header}>
            <span className={styles.headerIcon}>
              <Sparkles size={16} />
            </span>
            <div className={styles.headerText}>
              <strong>AI Assistant</strong>
              <span>Sample Racking helper</span>
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
            >
              <X size={18} />
            </button>
          </header>

          <div className={styles.messages} ref={scrollRef}>
            {thread.map((m, i) => (
              <div key={i} className={cn(styles.row, m.role === 'user' ? styles.rowUser : styles.rowBot)}>
                {m.role === 'assistant' && (
                  <span className={styles.botAvatar} aria-hidden>
                    <Bot size={15} />
                  </span>
                )}
                <div className={cn(styles.bubble, m.role === 'user' ? styles.bubbleUser : styles.bubbleBot)}>
                  {m.content}
                </div>
              </div>
            ))}

            {messages.length === 0 && !sending && (
              <div className={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className={styles.suggestion} onClick={() => void send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className={cn(styles.row, styles.rowBot)}>
                <span className={styles.botAvatar} aria-hidden>
                  <Bot size={15} />
                </span>
                <div className={cn(styles.bubble, styles.bubbleBot, styles.typing)}>
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          <div className={styles.inputRow}>
            <textarea
              ref={inputRef}
              className={styles.input}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask anything…"
              rows={1}
              disabled={sending}
            />
            <button
              type="button"
              className={styles.sendBtn}
              onClick={() => void send(input)}
              disabled={sending || !input.trim()}
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          </div>
          <p className={styles.disclaimer}>AI can make mistakes — double-check important info.</p>
        </div>
      )}
    </>
  )
}
