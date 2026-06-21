/**
 * Hive — Hook para comunicação com o Worker Python via WebSocket local.
 * Gerencia a conexão, reconexão automática e envio de comandos.
 */
import { useEffect, useRef, useCallback } from 'react'
import { useHiveStore } from '../store'

const WS_URL = 'ws://127.0.0.1:49152'
const RECONNECT_DELAY = 3000

export function useWorkerSocket() {
  const ws = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>()
  const { setWsConnected, updateMetrics, updateCredits, setWorkerActive, setNodeMode, setPausedByHeat, useHiveStore: store } = {
    setWsConnected: useHiveStore((s) => s.setWsConnected),
    updateMetrics: useHiveStore((s) => s.updateMetrics),
    updateCredits: useHiveStore((s) => s.updateCredits),
    setWorkerActive: useHiveStore((s) => s.setWorkerActive),
    setNodeMode: useHiveStore((s) => s.setNodeMode),
    setPausedByHeat: useHiveStore((s) => s.setPausedByHeat),
    useHiveStore: useHiveStore,
  }

  const connect = useCallback(() => {
    if (ws.current?.readyState === WebSocket.OPEN) return

    try {
      ws.current = new WebSocket(WS_URL)

      ws.current.onopen = () => {
        setWsConnected(true)
        console.log('[WS] Conectado ao worker local')
        // Pede identidade do nó ao conectar
        send({ command: 'get_identity' })
        send({ command: 'scan_models' })
      }

      ws.current.onclose = () => {
        setWsConnected(false)
        console.log('[WS] Desconectado. Reconectando em 3s...')
        reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY)
      }

      ws.current.onerror = () => {
        // Worker não está rodando ainda — silencia o erro e tenta depois
        ws.current?.close()
      }

      ws.current.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          handleMessage(data)
        } catch (e) {
          console.error('[WS] Mensagem inválida:', e)
        }
      }
    } catch (e) {
      reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY)
    }
  }, [])

  const handleMessage = useCallback((data: Record<string, unknown>) => {
    const event = data.event as string

    if (event === 'metrics_update') {
      const resources = data.resources as Record<string, number>
      const credits = data.credits as Record<string, number>
      const worker = data.worker as Record<string, unknown>

      updateMetrics({
        cpuPercent: resources.cpu_percent,
        ramAvailableMb: resources.ram_available_mb,
        cpuTemp: resources.cpu_temp,
        gpuTemp: resources.gpu_temp,
        workerCpu: resources.worker_cpu,
        workerRamMb: resources.worker_ram_mb,
        isSafe: resources.is_safe as unknown as boolean,
      })

      updateCredits({
        session: credits.session,
        ratePerSecond: credits.rate_per_second,
        ratePerHour: credits.rate_per_hour,
      })

      setWorkerActive(worker.is_active as boolean)
      setPausedByHeat(worker.paused_by_heat as boolean)
    }

    if (event === 'worker_paused') {
      setWorkerActive(false)
      setPausedByHeat(true)
    }

    if (event === 'temperature_safe') {
      setPausedByHeat(false)
    }

    if (data.ok && data.mode) {
      setNodeMode(data.mode as 'datauser' | 'userseed')
    }
  }, [updateMetrics, updateCredits, setWorkerActive, setPausedByHeat, setNodeMode])

  const send = useCallback((command: Record<string, unknown>) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(command))
    }
  }, [])

  // Inicia conexão
  useEffect(() => {
    connect()
    return () => {
      clearTimeout(reconnectTimer.current)
      ws.current?.close()
    }
  }, [connect])

  // Sync de UI -> Backend
  const workerActive = useHiveStore(s => s.workerActive)
  const workerLevel = useHiveStore(s => s.workerLevel)
  const nodeMode = useHiveStore(s => s.nodeMode)
  
  const prevActive = useRef(workerActive)
  const prevLevel = useRef(workerLevel)

  useEffect(() => {
    if (workerActive !== prevActive.current) {
      send({ command: workerActive ? 'start_worker' : 'stop_worker' })
      prevActive.current = workerActive
    }
  }, [workerActive, send])

  useEffect(() => {
    if (workerLevel !== prevLevel.current) {
      send({ command: 'set_level', level: workerLevel })
      prevLevel.current = workerLevel
    }
  }, [workerLevel, send])

  // Poll para scan_models se ainda não achou, pois Ollama pode demorar uns segundos pra ligar
  useEffect(() => {
    if (nodeMode === 'datauser') {
      const interval = setInterval(() => {
        send({ command: 'scan_models' })
      }, 5000)
      return () => clearInterval(interval)
    }
  }, [nodeMode, send])

  return null
}
