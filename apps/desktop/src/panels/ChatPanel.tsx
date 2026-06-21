import { useState, useRef, useEffect } from 'react'
import { useHiveStore, type Message } from '../store'
import { useSpeech } from '../hooks/useSpeech'
import { useMicrophone } from '../hooks/useMicrophone'

// Modelos disponíveis via Ollama local
const MODELS = [
  { id: 'gemma4:e4b',  label: 'Gemma 4 (9.6B)',  cost: 0.002, provider: 'ollama', badge: '🟣 Google' },
  { id: 'gemma3:4b',   label: 'Gemma 3 (4B)',    cost: 0.001, provider: 'ollama', badge: '🟣 Google' },
  { id: 'llama3.2:3b', label: 'Llama 3.2 (3B)',  cost: 0.001, provider: 'ollama', badge: '🦙 Meta' },
]

const OLLAMA_BASE = 'http://127.0.0.1:11434'

const SYSTEM_PROMPT = `Você é o Hive AI, um assistente de inteligência artificial rodando 100% localmente no computador do usuário. Você faz parte da rede Hive, uma plataforma descentralizada de compartilhamento de processamento de IA. Responda sempre em português brasileiro de forma clara, útil e amigável. Quando o usuário enviar código, analise com atenção. Quando enviar imagens, descreva e analise o conteúdo detalhadamente.`

// Chamada real ao Ollama com /api/chat (mantém contexto)
async function* streamOllamaChat(
  messages: { role: string; content: string; images?: string[] }[],
  model: string
): AsyncGenerator<string> {
  const response = await fetch(`${OLLAMA_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      options: {
        temperature: 0.7,
        num_predict: 2048,
      },
    }),
  })

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => response.statusText)
    throw new Error(`Ollama erro: ${errText}`)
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
        if (parsed.error) throw new Error(parsed.error)
        if (parsed.message?.content) yield parsed.message.content
      } catch (e) {
        if (e instanceof Error && e.message !== 'Unexpected end of JSON input') throw e
      }
    }
  }
}

// Converte File para base64
async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      // Remove o prefixo data:...;base64,
      resolve(result.split(',')[1] || result)
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function formatContent(content: string) {
  // Formatação: negrito, código inline, blocos de código
  const parts = content.split(/(```[\s\S]*?```|\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, i) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const code = part.slice(3, -3).replace(/^\w+\n/, '') // remove lang tag
      return <pre key={i} className="code-block"><code>{code}</code></pre>
    }
    if (part.startsWith('**') && part.endsWith('**'))
      return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`'))
      return <code key={i} className="inline-code">{part.slice(1, -1)}</code>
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
  const [attachedImage, setAttachedImage] = useState<{ file: File; preview: string; base64: string } | null>(null)
  const [attachedFile, setAttachedFile] = useState<{ name: string; content: string } | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Hooks de voz
  const { speak, stop: stopSpeaking, isSpeaking, autoRead, toggleAutoRead } = useSpeech()
  const { isListening, transcript, toggleListening, clearTranscript, isSupported: micSupported, error: micError } = useMicrophone()

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  // Quando o microfone captura texto, insere no input
  useEffect(() => {
    if (transcript) {
      setInput(prev => prev + (prev ? ' ' : '') + transcript)
      clearTranscript()
    }
  }, [transcript])

  // Monta array de mensagens para o Ollama com histórico completo
  const buildChatMessages = (userContent: string, imageBase64?: string, fileContent?: string) => {
    const chatMessages: { role: string; content: string; images?: string[] }[] = [
      { role: 'system', content: SYSTEM_PROMPT }
    ]

    // Adiciona histórico (últimas 20 mensagens para não estourar contexto)
    const recentMessages = messages.slice(-20)
    for (const msg of recentMessages) {
      if (msg.id === 'welcome') continue // pula mensagem de boas-vindas
      chatMessages.push({
        role: msg.role,
        content: msg.content,
      })
    }

    // Monta a mensagem do usuário atual
    let content = userContent
    if (fileContent) {
      content = `${userContent}\n\nConteúdo do arquivo:\n\`\`\`\n${fileContent}\n\`\`\``
    }

    const userMsg: { role: string; content: string; images?: string[] } = {
      role: 'user',
      content,
    }
    if (imageBase64) {
      userMsg.images = [imageBase64]
    }

    chatMessages.push(userMsg)
    return chatMessages
  }

  const handleSend = async () => {
    const trimmed = input.trim()
    if (!trimmed || isTyping) return

    const model = MODELS.find(m => m.id === selectedModel) ?? MODELS[0]

    // Mensagem do usuário (com indicadores de anexo)
    let displayContent = trimmed
    if (attachedFile) {
      displayContent = `📄 **${attachedFile.name}**\n\n${trimmed}`
    }

    const userMsg: Message = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: displayContent,
      timestamp: Date.now(),
      image: attachedImage?.preview,
    }

    addMessage(userMsg)
    setInput('')
    setIsTyping(true)

    if (textareaRef.current) textareaRef.current.style.height = 'auto'

    // Monta o histórico para o Ollama
    const chatMessages = buildChatMessages(
      trimmed,
      attachedImage?.base64,
      attachedFile?.content
    )

    // Limpa anexos
    const hadImage = !!attachedImage
    setAttachedImage(null)
    setAttachedFile(null)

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
    setIsTyping(false)

    try {
      let fullContent = ''
      for await (const token of streamOllamaChat(chatMessages, selectedModel)) {
        fullContent += token
        useHiveStore.setState((state) => ({
          messages: state.messages.map(m =>
            m.id === assistantId ? { ...m, content: fullContent } : m
          )
        }))
      }

      // Calcula custo aproximado
      const approxTokens = fullContent.split(' ').length * 1.3
      const cost = parseFloat((model.cost * approxTokens / 1000).toFixed(5))
      useHiveStore.setState((state) => ({
        messages: state.messages.map(m =>
          m.id === assistantId ? { ...m, creditCost: cost } : m
        )
      }))

      // Auto-read se ativado
      if (autoRead && fullContent) {
        speak(fullContent)
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      useHiveStore.setState((state) => ({
        messages: state.messages.map(m =>
          m.id === assistantId ? {
            ...m,
            content: `❌ **Erro ao conectar ao Ollama:** ${errorMsg}\n\nVerifique se o Ollama está rodando.`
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

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const base64 = await fileToBase64(file)
    const preview = URL.createObjectURL(file)
    setAttachedImage({ file, preview, base64 })
    e.target.value = '' // reset input
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const content = await file.text()
    setAttachedFile({ name: file.name, content: content.slice(0, 10000) }) // limita a 10k chars
    e.target.value = ''
  }

  // Drag & Drop de imagens
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file && file.type.startsWith('image/')) {
      const base64 = await fileToBase64(file)
      const preview = URL.createObjectURL(file)
      setAttachedImage({ file, preview, base64 })
    }
  }

  const currentModel = MODELS.find(m => m.id === selectedModel)

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--color-bg-base)' }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >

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
          {/* Toggle auto-leitura */}
          <button
            onClick={toggleAutoRead}
            title={autoRead ? 'Desativar leitura automática' : 'Ativar leitura automática'}
            style={{
              background: autoRead ? 'var(--color-hive-dim)' : 'transparent',
              border: `1px solid ${autoRead ? 'var(--color-hive)' : 'var(--color-border)'}`,
              borderRadius: 'var(--radius-sm)',
              padding: '4px 8px',
              cursor: 'pointer',
              fontSize: 14,
              color: autoRead ? 'var(--color-hive)' : 'var(--color-text-muted)',
              transition: 'all 0.15s ease',
            }}
          >
            {autoRead ? '🔊' : '🔇'}
          </button>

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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: '100%', overflow: 'hidden' }}>
              {/* Imagem anexada */}
              {msg.image && (
                <div style={{
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  maxWidth: 300,
                  marginBottom: 6,
                  border: '1px solid var(--color-border)',
                }}>
                  <img src={msg.image} alt="Imagem anexada" style={{ width: '100%', display: 'block' }} />
                </div>
              )}

              <div className="message-bubble">
                {formatContent(msg.content)}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {msg.model && (
                  <span style={{ fontSize: 10, color: 'var(--color-text-muted)', padding: '0 4px' }}>
                    {msg.model} {msg.creditCost ? `• −${msg.creditCost} ⬡` : ''}
                  </span>
                )}

                {/* Botão de ouvir (só em mensagens do assistente com conteúdo) */}
                {msg.role === 'assistant' && msg.content && msg.id !== 'welcome' && (
                  <button
                    onClick={() => isSpeaking ? stopSpeaking() : speak(msg.content)}
                    title={isSpeaking ? 'Parar leitura' : 'Ouvir resposta'}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 12,
                      padding: '2px 4px',
                      opacity: 0.6,
                      transition: 'opacity 0.15s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                    onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.6')}
                  >
                    {isSpeaking ? '⏹️' : '🔊'}
                  </button>
                )}
              </div>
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

      {/* Preview de anexo */}
      {(attachedImage || attachedFile) && (
        <div style={{
          padding: '8px 20px',
          background: 'var(--color-bg-surface)',
          borderTop: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}>
          {attachedImage && (
            <>
              <img src={attachedImage.preview} alt="Preview" style={{ height: 48, borderRadius: 6, border: '1px solid var(--color-border)' }} />
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>📷 {attachedImage.file.name}</span>
            </>
          )}
          {attachedFile && (
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>📄 {attachedFile.name} ({(attachedFile.content.length / 1000).toFixed(1)}k chars)</span>
          )}
          <button
            onClick={() => { setAttachedImage(null); setAttachedFile(null) }}
            style={{
              background: 'var(--color-red-dim)',
              border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: 'var(--radius-sm)',
              color: 'var(--color-red)',
              cursor: 'pointer',
              padding: '2px 8px',
              fontSize: 11,
            }}
          >
            ✕ Remover
          </button>
        </div>
      )}

      {/* Erro de microfone */}
      {micError && (
        <div style={{
          padding: '6px 20px',
          background: 'var(--color-red-dim)',
          fontSize: 11,
          color: 'var(--color-red)',
        }}>
          🎙️ {micError}
        </div>
      )}

      {/* Input */}
      <div className="chat-input-area">
        <div className="chat-input-wrap">
          {/* Botões de anexo */}
          <div style={{ display: 'flex', gap: 2, alignItems: 'center', paddingLeft: 4 }}>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleImageSelect}
            />
            <button
              onClick={() => imageInputRef.current?.click()}
              title="Anexar imagem"
              className="attach-btn"
            >
              📷
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.py,.js,.ts,.tsx,.jsx,.json,.md,.csv,.html,.css,.xml,.yaml,.yml,.toml,.cfg,.ini,.log,.sh,.bat"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              title="Anexar arquivo de texto"
              className="attach-btn"
            >
              📄
            </button>

            {/* Microfone */}
            {micSupported && (
              <button
                onClick={toggleListening}
                title={isListening ? 'Parar gravação' : 'Falar com microfone'}
                className="attach-btn"
                style={{
                  color: isListening ? 'var(--color-red)' : undefined,
                  animation: isListening ? 'pulse-dot 1s ease-in-out infinite' : undefined,
                }}
              >
                {isListening ? '⏺️' : '🎙️'}
              </button>
            )}
          </div>

          <textarea
            ref={textareaRef}
            id="chat-input"
            className="chat-input"
            placeholder={isListening ? '🎙️ Escutando... fale em português' : `Pergunte ao ${currentModel?.label ?? 'Hive AI'}... (Enter para enviar)`}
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
            Rede Hive P2P • 100% local • Histórico: {messages.length - 1} msgs
          </span>
          <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
            ~{currentModel?.cost.toFixed(3)}⬡ por token • Arraste imagens aqui
          </span>
        </div>
      </div>
    </div>
  )
}
