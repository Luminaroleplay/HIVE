/**
 * Hive — Hook de Speech-to-Text (Microfone PT-BR)
 * Usa a Web Speech API nativa do Chromium/Electron.
 */
import { useState, useRef, useCallback } from 'react'

// Interface para compatibilidade cross-browser
interface ISpeechRecognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: any) => void) | null
  onerror: ((event: any) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

declare global {
  interface Window {
    SpeechRecognition: new () => ISpeechRecognition
    webkitSpeechRecognition: new () => ISpeechRecognition
  }
}

export function useMicrophone() {
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interimText, setInterimText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<ISpeechRecognition | null>(null)

  const isSupported = typeof window !== 'undefined' && 
    !!(window.SpeechRecognition || window.webkitSpeechRecognition)

  const startListening = useCallback(() => {
    if (!isSupported) {
      setError('Reconhecimento de voz não suportado neste navegador')
      return
    }

    setError(null)
    setTranscript('')
    setInterimText('')

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    const recognition = new SpeechRecognition()

    recognition.lang = 'pt-BR'
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onstart = () => {
      setIsListening(true)
      console.log('[Mic] Escutando...')
    }

    recognition.onresult = (event: any) => {
      let final = ''
      let interim = ''

      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) {
          final += result[0].transcript + ' '
        } else {
          interim += result[0].transcript
        }
      }

      if (final) setTranscript(prev => prev + final)
      setInterimText(interim)
    }

    recognition.onerror = (event: any) => {
      console.error('[Mic] Erro:', event.error)
      if (event.error === 'not-allowed') {
        setError('Permissão de microfone negada. Permita o acesso nas configurações.')
      } else if (event.error === 'network') {
        setError('Erro de rede. O reconhecimento requer conexão com a internet.')
      } else {
        setError(`Erro no microfone: ${event.error}`)
      }
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      console.log('[Mic] Parado')
    }

    recognitionRef.current = recognition
    recognition.start()
  }, [isSupported])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      recognitionRef.current = null
    }
    setIsListening(false)
  }, [])

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }, [isListening, startListening, stopListening])

  // Texto final = transcrição confirmada + texto interim
  const fullText = (transcript + interimText).trim()

  return {
    isListening,
    transcript: fullText,
    interimText,
    error,
    isSupported,
    startListening,
    stopListening,
    toggleListening,
    clearTranscript: () => { setTranscript(''); setInterimText('') },
  }
}
