import { useHiveStore, type WorkerLevel } from '../store'

const LEVELS: { id: WorkerLevel; label: string; emoji: string; cpu: string; ram: string; temp: string; color: string }[] = [
  { id: 'eco',         label: 'ECO',         emoji: '🟢', cpu: '10%',  ram: '512MB',  temp: '<60°C', color: 'var(--color-green)'  },
  { id: 'balanced',    label: 'BALANCED',    emoji: '🟡', cpu: '25%',  ram: '1GB',    temp: '<70°C', color: '#eab308'             },
  { id: 'performance', label: 'PERFORMANCE', emoji: '🟠', cpu: '50%',  ram: '2GB',    temp: '<75°C', color: 'var(--color-orange)' },
  { id: 'max',         label: 'MAX (AFK)',   emoji: '🔴', cpu: '90%',  ram: '4GB',    temp: '<82°C', color: 'var(--color-red)'    },
]

function formatTemp(t: number) {
  return t > 0 ? `${t.toFixed(0)}°C` : '—'
}

function formatMb(mb: number) {
  return mb > 1024 ? `${(mb / 1024).toFixed(1)}GB` : `${mb.toFixed(0)}MB`
}

function StatBar({ value, max = 100, color }: { value: number; max?: number; color: string }) {
  const pct = Math.min(100, (value / max) * 100)
  return (
    <div className="progress-bar-wrap">
      <div
        className="progress-bar-fill"
        style={{ width: `${pct}%`, background: color, transition: 'width 0.5s ease' }}
      />
    </div>
  )
}

export default function WorkerPanel() {
  const { workerActive, workerLevel, nodeMode, pausedByHeat, metrics, credits, wsConnected, setWorkerLevel, setWorkerActive } = useHiveStore((s) => ({
    workerActive: s.workerActive,
    workerLevel: s.workerLevel,
    nodeMode: s.nodeMode,
    pausedByHeat: s.pausedByHeat,
    metrics: s.metrics,
    credits: s.credits,
    wsConnected: s.wsConnected,
    setWorkerLevel: s.setWorkerLevel,
    setWorkerActive: s.setWorkerActive,
  }))

  const currentLevel = LEVELS.find(l => l.id === workerLevel) ?? LEVELS[0]

  const tempStatus = () => {
    const t = Math.max(metrics.cpuTemp, metrics.gpuTemp)
    if (t < 0) return { label: 'N/D', cls: 'inactive' }
    if (t > 80) return { label: `${t.toFixed(0)}°C`, cls: 'danger' }
    if (t > 70) return { label: `${t.toFixed(0)}°C`, cls: 'warning' }
    return { label: `${t.toFixed(0)}°C`, cls: 'active' }
  }

  const temp = tempStatus()

  return (
    <div className="worker-panel">

      {/* Header do Worker */}
      <div className="card" style={{ background: pausedByHeat ? 'var(--color-red-dim)' : workerActive ? 'rgba(16,185,129,0.05)' : 'var(--color-bg-surface)' }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
          <div>
            <div className="flex items-center gap-sm" style={{ marginBottom: 6 }}>
              <div className={`status-dot ${pausedByHeat ? 'danger' : workerActive ? 'active' : 'inactive'}`} />
              <span className="text-lg font-semi">
                {pausedByHeat ? '🌡️ Pausado — Superaquecimento' : workerActive ? '⚡ Worker Ativo' : '💤 Worker Inativo'}
              </span>
            </div>
            <span className="text-sm text-secondary">
              Modo: <strong style={{ color: nodeMode === 'userseed' ? 'var(--color-hive)' : 'var(--color-blue)' }}>
                {nodeMode === 'userseed' ? '🌱 UserSeed (tem modelo local)' : '📡 DataUser (sem modelo local)'}
              </strong>
            </span>
          </div>

          {/* Botão Toggle Grande */}
          <button
            id="worker-toggle"
            className={`btn btn-lg ${workerActive ? 'btn-danger' : 'btn-primary'}`}
            style={{ minWidth: 120 }}
            onClick={() => setWorkerActive(!workerActive)}
            disabled={pausedByHeat || !wsConnected}
          >
            {pausedByHeat ? '🔴 Pausado' : workerActive ? '⏹ Parar' : '▶ Iniciar'}
          </button>
        </div>

        {pausedByHeat && (
          <div style={{
            padding: '10px 14px',
            background: 'var(--color-red-dim)',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: 'var(--radius-md)',
            fontSize: 12,
            color: 'var(--color-red)',
          }}>
            ⚠️ Worker pausado automaticamente por superaquecimento. Aguarde o resfriamento para retomar.
          </div>
        )}

        {!wsConnected && (
          <div style={{
            padding: '10px 14px',
            background: 'var(--color-bg-overlay)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            fontSize: 12,
            color: 'var(--color-text-muted)',
          }}>
            🔄 Aguardando worker Python... Execute: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-hive)' }}>python worker.py</code>
          </div>
        )}
      </div>

      {/* Seleção de Nível */}
      <div className="card">
        <div style={{ marginBottom: 16 }}>
          <span className="text-sm text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>Nível de Compartilhamento</span>
          <p className="text-xs text-muted" style={{ marginTop: 4 }}>
            Controla quanto do seu PC é cedido para a rede. O Worker nunca ultrapassa o limite configurado.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {LEVELS.map(level => (
            <button
              key={level.id}
              id={`level-${level.id}`}
              onClick={() => setWorkerLevel(level.id)}
              style={{
                padding: '12px 8px',
                border: `2px solid ${workerLevel === level.id ? level.color : 'var(--color-border)'}`,
                borderRadius: 'var(--radius-md)',
                background: workerLevel === level.id ? `${level.color}15` : 'var(--color-bg-base)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <span style={{ fontSize: 18 }}>{level.emoji}</span>
              <span style={{ fontSize: 10, fontWeight: 700, color: workerLevel === level.id ? level.color : 'var(--color-text-muted)', letterSpacing: '0.05em' }}>{level.label}</span>
              <span style={{ fontSize: 9, color: 'var(--color-text-muted)' }}>CPU {level.cpu}</span>
              <span style={{ fontSize: 9, color: 'var(--color-text-muted)' }}>{level.ram}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Métricas em Tempo Real */}
      <div className="metric-grid">
        {/* CPU */}
        <div className="metric-card">
          <span className="metric-label">CPU — Worker</span>
          <span className="metric-value" style={{ color: metrics.workerCpu > 80 ? 'var(--color-red)' : 'var(--color-text-primary)' }}>
            {metrics.workerCpu.toFixed(1)}<span style={{ fontSize: 14, color: 'var(--color-text-muted)' }}>%</span>
          </span>
          <StatBar value={metrics.workerCpu} color={metrics.workerCpu > 80 ? 'var(--color-red)' : 'var(--color-green)'} />
          <span className="metric-sub">Sistema: {metrics.cpuPercent.toFixed(0)}%</span>
        </div>

        {/* RAM */}
        <div className="metric-card">
          <span className="metric-label">RAM — Worker</span>
          <span className="metric-value">
            {formatMb(metrics.workerRamMb)}
          </span>
          <StatBar value={metrics.workerRamMb} max={4096} color="var(--color-blue)" />
          <span className="metric-sub">Livre: {formatMb(metrics.ramAvailableMb)}</span>
        </div>

        {/* Temperatura CPU */}
        <div className="metric-card">
          <span className="metric-label">Temperatura CPU</span>
          <div className="flex items-center gap-sm">
            <div className={`status-dot ${temp.cls}`} />
            <span className="metric-value" style={{ color: metrics.cpuTemp > 75 ? 'var(--color-orange)' : metrics.cpuTemp > 80 ? 'var(--color-red)' : 'var(--color-text-primary)' }}>
              {formatTemp(metrics.cpuTemp)}
            </span>
          </div>
          <span className="metric-sub">Limite: {currentLevel.temp}</span>
        </div>

        {/* Créditos da sessão */}
        <div className="metric-card" style={{ borderColor: 'rgba(245,158,11,0.2)', background: 'var(--color-hive-dim)' }}>
          <span className="metric-label">Créditos (Sessão)</span>
          <span className="metric-value" style={{ color: 'var(--color-hive)', fontSize: 22 }}>
            {credits.session.toFixed(4)} ⬡
          </span>
          {workerActive ? (
            <span className="metric-sub text-green">+{credits.ratePerHour.toFixed(2)}/hora</span>
          ) : (
            <span className="metric-sub">Ative o worker para ganhar</span>
          )}
        </div>
      </div>

      {/* Dica sobre modo AFK */}
      <div style={{
        padding: '12px 16px',
        background: 'var(--color-bg-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md)',
        fontSize: 12,
        color: 'var(--color-text-secondary)',
        lineHeight: 1.6,
      }}>
        💡 <strong style={{ color: 'var(--color-text-primary)' }}>Dica:</strong> Se for se ausentar do PC, selecione o nível <strong style={{ color: 'var(--color-red)' }}>MAX (AFK)</strong> para acumular créditos mais rapidamente. O watchdog de temperatura protege seu hardware automaticamente.
      </div>

    </div>
  )
}
