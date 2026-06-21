/**
 * Hive — Store Global de Estado (Zustand)
 * Gerencia o estado da UI: aba ativa, worker, créditos e métricas em tempo real.
 */
import { create } from 'zustand'

export type Tab = 'chat' | 'worker' | 'credits'
export type WorkerLevel = 'eco' | 'balanced' | 'performance' | 'max'
export type NodeMode = 'datauser' | 'userseed'

export interface Metrics {
  cpuPercent: number
  ramAvailableMb: number
  cpuTemp: number
  gpuTemp: number
  workerCpu: number
  workerRamMb: number
  isSafe: boolean
}

export interface Credits {
  session: number
  total: number
  ratePerSecond: number
  ratePerHour: number
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  model?: string
  creditCost?: number
  image?: string  // URL da imagem anexada (preview local)
}

interface HiveState {
  // Navegação
  activeTab: Tab
  setActiveTab: (tab: Tab) => void

  // Worker
  workerActive: boolean
  workerLevel: WorkerLevel
  nodeMode: NodeMode
  pausedByHeat: boolean
  connectedNodes: number
  nodeId: string

  setWorkerActive: (active: boolean) => void
  setWorkerLevel: (level: WorkerLevel) => void
  setNodeMode: (mode: NodeMode) => void
  setPausedByHeat: (paused: boolean) => void

  // Métricas em tempo real
  metrics: Metrics
  updateMetrics: (metrics: Partial<Metrics>) => void

  // Créditos
  credits: Credits
  updateCredits: (credits: Partial<Credits>) => void

  // Chat
  messages: Message[]
  selectedModel: string
  isTyping: boolean

  addMessage: (msg: Message) => void
  setSelectedModel: (model: string) => void
  setIsTyping: (typing: boolean) => void
  clearChat: () => void

  // WebSocket com o worker local
  wsConnected: boolean
  setWsConnected: (connected: boolean) => void
}

export const useHiveStore = create<HiveState>((set) => ({
  // Navegação
  activeTab: 'chat',
  setActiveTab: (tab) => set({ activeTab: tab }),

  // Worker
  workerActive: false,
  workerLevel: 'eco',
  nodeMode: 'datauser',
  pausedByHeat: false,
  connectedNodes: 0,
  nodeId: 'loading...',

  setWorkerActive: (active) => set({ workerActive: active }),
  setWorkerLevel: (level) => set({ workerLevel: level }),
  setNodeMode: (mode) => set({ nodeMode: mode }),
  setPausedByHeat: (paused) => set({ pausedByHeat: paused }),

  // Métricas
  metrics: {
    cpuPercent: 0,
    ramAvailableMb: 0,
    cpuTemp: -1,
    gpuTemp: -1,
    workerCpu: 0,
    workerRamMb: 0,
    isSafe: true,
  },
  updateMetrics: (metrics) => set((state) => ({ metrics: { ...state.metrics, ...metrics } })),

  // Créditos
  credits: {
    session: 0,
    total: 0,
    ratePerSecond: 0,
    ratePerHour: 0,
  },
  updateCredits: (credits) => set((state) => ({ credits: { ...state.credits, ...credits } })),

  // Chat
  messages: [
    {
      id: 'welcome',
      role: 'assistant',
      content: 'Olá! Sou o **Hive AI**, rodando **Gemma 4** localmente no seu PC. Ative o **Worker** para começar a ganhar créditos enquanto programa. Como posso ajudar?',
      timestamp: Date.now(),
      model: 'gemma4:e4b',
    }
  ],
  selectedModel: 'gemma4:e4b',
  isTyping: false,

  addMessage: (msg) => set((state) => ({ messages: [...state.messages, msg] })),
  setSelectedModel: (model) => set({ selectedModel: model }),
  setIsTyping: (typing) => set({ isTyping: typing }),
  clearChat: () => set({ messages: [] }),

  // WebSocket
  wsConnected: false,
  setWsConnected: (connected) => set({ wsConnected: connected }),
}))
