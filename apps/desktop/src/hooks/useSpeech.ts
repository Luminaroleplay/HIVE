/**
 * Hive — Hook de Text-to-Speech (Voz feminina PT-BR)
 * Usa a Web Speech API nativa do Chromium/Electron.
 */
import { useState, useEffect, useRef, useCallback } from 'react'

interface SpeechOptions {
  rate?: number
  pitch?: number
  volume?: number
}

export function useSpeech(options: SpeechOptions = {}) {
  const { rate = 1.0, pitch = 1.1, volume = 1.0 } = options
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [autoRead, setAutoRead] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const selectedVoice = useRef<SpeechSynthesisVoice | null>(null)
  const synth = useRef(window.speechSynthesis)

  // Carrega vozes disponíveis
  useEffect(() => {
    const loadVoices = () => {
      const available = synth.current.getVoices()
      setVoices(available)

      // Prioridade: Microsoft Maria (pt-BR feminina no Windows)
      const ptFemale =
        available.find(v => v.lang === 'pt-BR' && /maria|female|feminina/i.test(v.name)) ||
        available.find(v => v.lang === 'pt-BR') ||
        available.find(v => v.lang.startsWith('pt')) ||
        available[0]

      selectedVoice.current = ptFemale || null

      if (ptFemale) {
        console.log(`[Speech] Voz selecionada: ${ptFemale.name} (${ptFemale.lang})`)
      }
    }

    loadVoices()
    synth.current.onvoiceschanged = loadVoices

    return () => {
      synth.current.onvoiceschanged = null
    }
  }, [])

  const speak = useCallback((text: string) => {
    if (!text.trim() || !synth.current) return

    // Cancela fala anterior
    synth.current.cancel()

    // Remove markdown para leitura limpa
    const cleanText = text
      .replace(/\*\*([^*]+)\*\*/g, '$1')   // negrito
      .replace(/`([^`]+)`/g, '$1')          // código inline
      .replace(/```[\s\S]*?```/g, 'bloco de código omitido') // blocos de código
      .replace(/#{1,6}\s/g, '')              // headers
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // links
      .replace(/[❌✅🐝⬡🟣🦙⚡💡🌡️🔴🟢🟡🟠]/g, '') // emojis
      .trim()

    if (!cleanText) return

    const utterance = new SpeechSynthesisUtterance(cleanText)
    utterance.lang = 'pt-BR'
    utterance.rate = rate
    utterance.pitch = pitch
    utterance.volume = volume

    if (selectedVoice.current) {
      utterance.voice = selectedVoice.current
    }

    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => setIsSpeaking(false)

    synth.current.speak(utterance)
  }, [rate, pitch, volume])

  const stop = useCallback(() => {
    synth.current.cancel()
    setIsSpeaking(false)
  }, [])

  const toggleAutoRead = useCallback(() => {
    setAutoRead(prev => !prev)
  }, [])

  return {
    speak,
    stop,
    isSpeaking,
    autoRead,
    toggleAutoRead,
    voiceName: selectedVoice.current?.name ?? 'Nenhuma',
    hasVoices: voices.length > 0,
  }
}
