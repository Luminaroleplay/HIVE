import { useHiveStore } from '../store'

const LEVEL_LABELS: Record<string, string> = {
  userseed: '🌱 UserSeed',
  datauser: '📡 DataUser',
}

// Histórico simulado para o Alpha (em produção vem do servidor)
const MOCK_HISTORY = [
  { id: 'tx1', type: 'earn', amount: 1.25,  label: 'Worker ECO — 30 min',          ts: Date.now() - 1800000 },
  { id: 'tx2', type: 'spend', amount: -0.08, label: 'Chat — llama-3.2-3b (12 msgs)', ts: Date.now() - 900000 },
  { id: 'tx3', type: 'earn', amount: 4.50,  label: 'Worker MAX — 15 min (AFK)',     ts: Date.now() - 300000 },
  { id: 'tx4', type: 'spend', amount: -0.12, label: 'Chat — DeepSeek Coder (5 msgs)', ts: Date.now() - 60000  },
]

function timeAgo(ts: number) {
  const diff = (Date.now() - ts) / 1000
  if (diff < 60) return `${Math.floor(diff)}s atrás`
  if (diff < 3600) return `${Math.floor(diff / 60)}min atrás`
  return `${Math.floor(diff / 3600)}h atrás`
}

export default function CreditsPanel() {
  const { credits, nodeMode, workerLevel, workerActive } = useHiveStore((s) => ({
    credits: s.credits,
    nodeMode: s.nodeMode,
    workerLevel: s.workerLevel,
    workerActive: s.workerActive,
  }))

  // Simula saldo total (sessão + saldo anterior mock)
  const totalBalance = (credits.session + 12.67).toFixed(4)
  const projectedDaily = (credits.ratePerHour * 24).toFixed(2)
  const projectedMonthly = (credits.ratePerHour * 24 * 30).toFixed(0)

  return (
    <div className="credits-panel">

      {/* Hero — Saldo */}
      <div className="credits-hero">
        <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
          Saldo Total ⬡
        </p>
        <div className="credits-balance">{totalBalance}</div>
        <p style={{ marginTop: 12, fontSize: 13, color: 'var(--color-text-secondary)' }}>
          Hive Credits (HC) — {LEVEL_LABELS[nodeMode]}
        </p>
        {workerActive && (
          <div style={{ marginTop: 16, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 16px', background: 'var(--color-green-dim)', borderRadius: 'var(--radius-full)' }}>
            <div className="status-dot active" />
            <span style={{ fontSize: 12, color: 'var(--color-green)', fontWeight: 600 }}>
              Ganhando +{credits.ratePerSecond.toFixed(4)} ⬡/seg
            </span>
          </div>
        )}
      </div>

      {/* Stats de Projeção */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[
          { label: 'Esta Sessão',  value: `${credits.session.toFixed(4)} ⬡`, color: 'var(--color-hive)' },
          { label: 'Projeção/Dia', value: workerActive ? `${projectedDaily} ⬡` : '—', color: 'var(--color-text-primary)' },
          { label: 'Projeção/Mês', value: workerActive ? `${projectedMonthly} ⬡` : '—', color: 'var(--color-text-primary)' },
        ].map(stat => (
          <div key={stat.label} className="card" style={{ textAlign: 'center', padding: '16px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 8, textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.05em' }}>
              {stat.label}
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)', color: stat.color }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Nível atual e taxa */}
      <div className="card">
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <span className="text-sm font-semi">Configuração Atual</span>
          <span className="badge badge-hive">{workerLevel.toUpperCase()}</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {[
            { label: 'Modo do Nó',     value: LEVEL_LABELS[nodeMode] },
            { label: 'Taxa/hora',       value: `${credits.ratePerHour.toFixed(3)} ⬡` },
            { label: 'Taxa/segundo',    value: `${credits.ratePerSecond.toFixed(4)} ⬡` },
            { label: 'Status',          value: workerActive ? '⚡ Ativo' : '💤 Pausado' },
          ].map(item => (
            <div key={item.label} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: 10, color: 'var(--color-text-muted)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.05em' }}>{item.label}</span>
              <span style={{ fontSize: 13, color: 'var(--color-text-primary)', fontFamily: 'var(--font-mono)' }}>{item.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Histórico de Transações */}
      <div className="card">
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <span className="text-sm font-semi">Histórico de Transações</span>
          <span className="text-xs text-muted">Últimas {MOCK_HISTORY.length}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {MOCK_HISTORY.map(tx => (
            <div key={tx.id} style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 12px',
              background: 'var(--color-bg-base)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 12, color: 'var(--color-text-primary)' }}>{tx.label}</span>
                <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>{timeAgo(tx.ts)}</span>
              </div>
              <span style={{
                fontSize: 13,
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                color: tx.type === 'earn' ? 'var(--color-green)' : 'var(--color-text-muted)',
              }}>
                {tx.type === 'earn' ? '+' : ''}{tx.amount.toFixed(2)} ⬡
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Roadmap de Recompensas */}
      <div style={{
        padding: '14px 16px',
        background: 'var(--color-bg-surface)',
        border: '1px dashed rgba(245,158,11,0.25)',
        borderRadius: 'var(--radius-md)',
        fontSize: 12,
        color: 'var(--color-text-secondary)',
        lineHeight: 1.6,
      }}>
        🛣️ <strong style={{ color: 'var(--color-hive)' }}>Em breve:</strong> Créditos Hive poderão ser convertidos em tokens on-chain (Blockchain). Acumule agora!
      </div>

    </div>
  )
}
