import { useState, useRef, useEffect } from 'react'
import { useHiveStore, type Message } from '../store'

// Modelos disponíveis via Ollama local (detecção automática na inicialização)
const MODELS = [
  { id: 'gemma4:e4b',  label: 'Gemma 4 (9.6B)',  cost: 0.002, provider: 'ollama', badge: '🟣 Google' },
  { id: 'gemma3:4b',   label: 'Gemma 3 (4B)',    cost: 0.001, provider: 'ollama', badge: '🟣 Google' },
  { id: 'llama3.2:3b', label: 'Llama 3.2 (3B)',  cost: 0.001, provider: 'ollama', badge: '🦙 Meta' },
]

const OLLAMA_BASE = 'http://127.0.0.1:11434'

// Chamada real ao Ollama com streaming de tokens
async function* streamOllamaResponse(prompt: string, model: string): AsyncGenerator<string> {
  const response = await fetch(`${OLLAMA_BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: true,
      options: {
        temperature: 0.7,
        num_predict: 1024,
      },
    }),
  })

  if (!response.ok || !response.body) {
    throw new Error(`Ollama erro: ${response.statusText}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    const chunk = decoder.decode(value, { stream: true })
    for (const line of chunk.split('\n').filter(Boolean)) {
      try {
        const parsed = JSON.parse(line)
        if (parsed.response) yield parsed.response
      } catch { /* ignora linhas incompletas */ }
    }
  }
}


function formatContent(content: string) {
  // Formatação básica: negrito e código inline
  const parts = content.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**'))
      return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`'))
      return <code key={i}>{part.slice(1, -1)}</code>
    return <span key={i}>{part}</span>
  })
}

export default function ChatPanel() {
  const { messages, selectedModel, isTyping, addMessage, setSelectedModel, setIsTyping, credits } = useHiveStore((s) => ({
    messages: s.messages,
    selectedModel: s.selectedModel,
    isTyping: s.isTyping,
    addMessage: s.addMessage,
    setSelectedModel: s.setSelectedModel,
    setIsTyping: s.setIsTyping,
    credits: s.credits,
  }))

  const [input, setInput] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  const handleSend = async () => {
    const trimmed = input.trim()
    if (!trimmed || isTyping) return

    const model = MODELS.find(m => m.id === selectedModel) ?? MODELS[0]

    const userMsg: Message = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    }

    addMessage(userMsg)
    setInput('')
    setIsTyping(true)

    if (textareaRef.current) textareaRef.current.style.height = 'auto'

    // Cria a mensagem do assistente vazia para preencher via streaming
    const assistantId = `msg_${Date.now()}_ai`
    const assistantMsg: Message = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      model: selectedModel,
    }
    addMessage(assistantMsg)
    setIsTyping(false) // remove o "..." assim que começa a receber tokens

    try {
      let fullContent = ''
      for await (const token of streamOllamaResponse(trimmed, selectedModel)) {
        fullContent += token
        // Atualiza a mensagem token a token usando o store
        useHiveStore.setState((state) => ({
          messages: state.messages.map(m =>
            m.id === assistantId ? { ...m, content: fullContent } : m
          )
        }))
      }
      // Calcula custo aproximado (tokens / 4 ≈ palavras)
      const approxTokens = fullContent.split(' ').length * 1.3
      const cost = parseFloat((model.cost * approxTokens / 1000).toFixed(5))
      useHiveStore.setState((state) => ({
        messages: state.messages.map(m =>
          m.id === assistantId ? { ...m, creditCost: cost } : m
        )
      }))
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      useHiveStore.setState((state) => ({
        messages: state.messages.map(m =>
          m.id === assistantId ? {
            ...m,
            content: `❌ **Erro ao conectar ao Ollama:** ${errorMsg}\n\nVerifique se o Ollama está rodando: \`ollama serve\``
          } : m
        )
      }))
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
  }

  const currentModel = MODELS.find(m => m.id === selectedModel)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--color-bg-base)' }}>

      {/* Cabeçalho do Chat */}
      <div style={{
        padding: '12px 20px',
        background: 'var(--color-bg-surface)',
        borderBottom: '1px solid var(--color-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
      }}>
        <div className="flex items-center gap-sm">
          <span style={{ fontSize: 13, color: 'var(--color-text-muted)', fontWeight: 500 }}>Modelo:</span>
          <div className="model-selector" style={{ padding: 0 }}>
            {MODELS.map(m => (
              <button
                key={m.id}
                id={`model-${m.id}`}
                className={`model-chip ${selectedModel === m.id ? 'active' : ''}`}
                onClick={() => setSelectedModel(m.id)}
              >
                <span>{m.label}</span>
                <span style={{ opacity: 0.6 }}>{m.cost.toFixed(3)}⬡/tok</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-sm">
          <span className="badge badge-hive">
            {credits.session.toFixed(3)} ⬡ saldo
          </span>
          {credits.ratePerHour > 0 && (
            <span className="badge badge-green">
              +{credits.ratePerHour.toFixed(1)}/h
            </span>
          )}
        </div>
      </div>

      {/* Mensagens */}
      <div className="chat-messages">
        {messages.map((msg, idx) => (
          <div
            key={msg.id}
            className={`message ${msg.role} animate-in`}
            style={{ animationDelay: `${idx * 0.03}s` }}
          >
            <div className="message-avatar">
              {msg.role === 'user' ? '👤' : '🐝'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="message-bubble">
                {formatContent(msg.content)}
              </div>
              {msg.model && (
                <span style={{ fontSize: 10, color: 'var(--color-text-muted)', padding: '0 4px' }}>
                  {msg.model} {msg.creditCost ? `• −${msg.creditCost} ⬡` : ''}
                </span>
              )}
            </div>
          </div>
        ))}

        {/* Indicador de digitação */}
        {isTyping && (
          <div className="message assistant animate-in">
            <div className="message-avatar">🐝</div>
            <div className="message-bubble">
              <div style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '4px 0' }}>
                {[0, 1, 2].map(i => (
                  <div
                    key={i}
                    style={{
                      width: 6, height: 6,
                      borderRadius: '50%',
                      background: 'var(--color-text-muted)',
                      animation: `pulse-dot 1s ease-in-out ${i * 0.2}s infinite`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="chat-input-area">
        <div className="chat-input-wrap">
          <textarea
            ref={textareaRef}
            id="chat-input"
            className="chat-input"
            placeholder={`Pergunte ao ${currentModel?.label ?? 'Hive AI'}... (Enter para enviar, Shift+Enter para quebrar linha)`}
            value={input}
            onChange={handleTextareaInput}
            onKeyDown={handleKeyDown}
            rows={1}
          />
          <button
            id="send-button"
            className="send-btn"
            onClick={handleSend}
            disabled={!input.trim() || isTyping}
            title="Enviar mensagem"
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 4px' }}>
          <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
            Rede Hive P2P • Dados criptografados antes de sair do seu PC
          </span>
          <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
            ~{currentModel?.cost.toFixed(3)}⬡ por token
          </span>
        </div>
      </div>
    </div>
  )
}
