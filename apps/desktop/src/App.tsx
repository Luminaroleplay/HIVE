import { useHiveStore, type Tab } from './store'
import { useWorkerSocket } from './hooks/useWorkerSocket'
import { useLocalWorker } from './hooks/useLocalWorker'
import ChatPanel from './panels/ChatPanel'
import WorkerPanel from './panels/WorkerPanel'
import CreditsPanel from './panels/CreditsPanel'

// Ícones SVG inline (leve, sem dependência extra)
const IconChat    = () => <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
const IconWorker  = () => <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
const IconCredits = () => <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>

const TABS: { id: Tab; icon: () => JSX.Element; label: string }[] = [
  { id: 'chat',    icon: IconChat,    label: 'Chat' },
  { id: 'worker',  icon: IconWorker,  label: 'Worker' },
  { id: 'credits', icon: IconCredits, label: 'Créditos' },
]

export default function App() {
  const { activeTab, setActiveTab, workerActive, wsConnected, nodeMode, credits, pausedByHeat } = useHiveStore((s) => ({
    activeTab: s.activeTab,
    setActiveTab: s.setActiveTab,
    workerActive: s.workerActive,
    wsConnected: s.wsConnected,
    nodeMode: s.nodeMode,
    credits: s.credits,
    pausedByHeat: s.pausedByHeat,
  }))

  // Inicia conexão com o worker Python em background (fallback P2P)
  useWorkerSocket()
  // Worker local: acumula créditos e verifica Ollama sem depender do Python
  useLocalWorker()

  const statusClass = pausedByHeat ? 'danger' : workerActive ? 'active' : 'inactive'

  return (
    <div className="app-shell">
      {/* Sidebar de Navegação */}
      <nav className="sidebar">
        <div className="sidebar-logo" title="Hive">🐝</div>

        <div className="sidebar-nav">
          {TABS.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              id={`nav-${id}`}
              className={`nav-btn ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
              title={label}
            >
              <Icon />
            </button>
          ))}
        </div>

        {/* Status de conexão com o worker */}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <div
            className={`status-dot ${statusClass}`}
            title={
              pausedByHeat ? 'Pausado por temperatura' :
              workerActive ? 'Worker ativo' :
              wsConnected ? 'Conectado (inativo)' : 'Worker offline'
            }
          />
          <span style={{ fontSize: '9px', color: 'var(--color-text-muted)', fontWeight: 600 }}>
            {nodeMode === 'userseed' ? 'SEED' : 'NODE'}
          </span>
        </div>
      </nav>

      {/* Área de Conteúdo */}
      <div className="content-area">
        {/* Barra de Título */}
        <div className="title-bar">
          <span className="title-bar-text">
            Hive — {activeTab === 'chat' ? 'AI Chat' : activeTab === 'worker' ? 'Worker Panel' : 'Credits'}
          </span>
          <span className="title-bar-badge">
            {credits.session.toFixed(2)} ⬡
          </span>
          {workerActive && (
            <span className="title-bar-badge" style={{ background: 'var(--color-green-dim)', color: 'var(--color-green)' }}>
              +{credits.ratePerHour.toFixed(1)}/h
            </span>
          )}
        </div>

        {/* Painéis */}
        <div className="panel">
          {activeTab === 'chat'    && <ChatPanel />}
          {activeTab === 'worker'  && <WorkerPanel />}
          {activeTab === 'credits' && <CreditsPanel />}
        </div>
      </div>
    </div>
  )
}
