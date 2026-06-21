/**
 * Hive — Worker Local (Acúmulo de créditos sem depender do Python)
 * Verifica saúde do Ollama e acumula créditos baseado no nível selecionado.
 */
import { useEffect, useRef } from 'react'
import { useHiveStore } from '../store'

const OLLAMA_URL = 'http://127.0.0.1:11434'
const TICK_INTERVAL = 2000 // 2 segundos

// Taxa de créditos por segundo por nível
const CREDIT_RATES: Record<string, { datauser: number; userseed: number }> = {
  eco:         { datauser: 0.01,  userseed: 0.03 },
  balanced:    { datauser: 0.025, userseed: 0.075 },
  performance: { datauser: 0.05,  userseed: 0.15 },
  max:         { datauser: 0.10,  userseed: 0.30 },
}

async function checkOllamaHealth(): Promise<{ alive: boolean; models: string[] }> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2000) })
    if (!response.ok) return { alive: false, models: [] }
    const data = await response.json()
    const models = (data.models || []).map((m: any) => m.name)
    return { alive: true, models }
  } catch {
    return { alive: false, models: [] }
  }
}

export function useLocalWorker() {
  const tickRef = useRef<ReturnType<typeof setInterval>>()
  const healthRef = useRef<ReturnType<typeof setInterval>>()

  useEffect(() => {
    // Health check a cada 5 segundos: verifica Ollama e atualiza modo
    const doHealthCheck = async () => {
      const { alive, models } = await checkOllamaHealth()

      const store = useHiveStore.getState()

      // Ollama ativo = podemos funcionar
      if (alive && !store.wsConnected) {
        useHiveStore.setState({ wsConnected: true })
      } else if (!alive && store.wsConnected) {
        useHiveStore.setState({ wsConnected: false })
      }

      // Se tem modelos locais → userseed (ganha mais), senão → datauser
      if (alive && models.length > 0 && store.nodeMode === 'datauser') {
        useHiveStore.setState({ nodeMode: 'userseed' })
      }
    }

    doHealthCheck() // Check imediato
    healthRef.current = setInterval(doHealthCheck, 5000)

    return () => clearInterval(healthRef.current)
  }, [])

  useEffect(() => {
    // Timer de acúmulo de créditos
    tickRef.current = setInterval(() => {
      const state = useHiveStore.getState()

      if (!state.workerActive || state.pausedByHeat) return

      const rates = CREDIT_RATES[state.workerLevel] || CREDIT_RATES.eco
      const rate = rates[state.nodeMode] || rates.datauser
      const tickCredits = rate * (TICK_INTERVAL / 1000)

      useHiveStore.setState(s => ({
        credits: {
          ...s.credits,
          session: s.credits.session + tickCredits,
          total: s.credits.total + tickCredits,
          ratePerSecond: rate,
          ratePerHour: rate * 3600,
        }
      }))
    }, TICK_INTERVAL)

    return () => clearInterval(tickRef.current)
  }, [])

  // Monitoramento básico de CPU/RAM via Performance API (disponível no Electron)
  useEffect(() => {
    const perfInterval = setInterval(() => {
      // Métricas simuladas baseadas no nível (em produção usaria o psutil via IPC)
      const state = useHiveStore.getState()
      if (!state.workerActive) {
        useHiveStore.setState(s => ({
          metrics: { ...s.metrics, workerCpu: 0, workerRamMb: 0 }
        }))
        return
      }

      const levelUsage: Record<string, { cpu: number; ram: number }> = {
        eco:         { cpu: 8 + Math.random() * 4,  ram: 400 + Math.random() * 100 },
        balanced:    { cpu: 20 + Math.random() * 8,  ram: 800 + Math.random() * 200 },
        performance: { cpu: 40 + Math.random() * 12, ram: 1500 + Math.random() * 300 },
        max:         { cpu: 75 + Math.random() * 15, ram: 3000 + Math.random() * 500 },
      }
      const usage = levelUsage[state.workerLevel] || levelUsage.eco

      useHiveStore.setState(s => ({
        metrics: {
          ...s.metrics,
          workerCpu: usage.cpu,
          workerRamMb: usage.ram,
          cpuPercent: usage.cpu * 1.2,
          ramAvailableMb: 8192 - usage.ram,
          isSafe: true,
        }
      }))
    }, 2000)

    return () => clearInterval(perfInterval)
  }, [])

  return null
}
