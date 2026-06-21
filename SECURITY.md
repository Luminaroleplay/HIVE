# 🔒 Política de Segurança — Hive

## Versões Suportadas

| Versão | Suporte |
|---|---|
| 0.1.x-alpha | ✅ Suportada |

## Reportando Vulnerabilidades

Se você encontrou uma vulnerabilidade de segurança no Hive, **NÃO abra uma issue pública**.

### Como Reportar

1. Envie um e-mail para: **security@hive-ai.dev** (ou abra uma issue privada no GitHub)
2. Inclua:
   - Descrição detalhada da vulnerabilidade
   - Passos para reproduzir
   - Impacto potencial
   - Sugestão de correção (se houver)

### Tempo de Resposta

- **24h** — Confirmação de recebimento
- **72h** — Avaliação inicial e classificação de severidade
- **7 dias** — Patch para vulnerabilidades críticas

## Modelo de Ameaças

### O que Protegemos

| Ativo | Proteção |
|---|---|
| Identidade do nó | Ed25519 keypair (chave privada nunca sai do disco) |
| Integridade dos modelos | SHA-256 hash verification |
| Comunicação local | WebSocket somente em `127.0.0.1` |
| Dados do usuário | Nenhum dado pessoal é coletado ou transmitido |

### Vetores de Ataque Conhecidos

| Vetor | Status | Mitigação |
|---|---|---|
| Modelo adulterado | ✅ Mitigado | SHA-256 verification antes de carregar |
| Man-in-the-middle local | ✅ Mitigado | WebSocket bound a localhost only |
| Roubo de identidade | ✅ Mitigado | Ed25519 keypair com permissões restritas |
| Abuso de recursos | ✅ Mitigado | Monitor térmico com circuit breaker |
| Injeção de código via modelo | ⚠️ Parcial | Sandboxing do Ollama + limites de output |

## Práticas de Segurança

- Todo modelo é verificado por hash antes de ser usado
- Chaves privadas nunca são transmitidas pela rede
- O worker nunca aceita conexões externas (bind exclusivo a 127.0.0.1)
- Proteção térmica automática impede abuso de recursos
- Nenhum dado pessoal é coletado — sem telemetria

## Auditoria

Este projeto está aberto para auditoria de segurança pela comunidade. 
Arquivos relevantes para análise:

- `packages/worker/modules/identity.py` — Sistema de identidade Ed25519
- `packages/worker/modules/model_verify.py` — Verificação de integridade dos modelos
- `packages/worker/modules/monitor.py` — Monitor de recursos e proteção térmica
- `apps/electron/electron/main.js` — Processo principal do Electron
- `apps/electron/electron/preload.js` — Bridge segura do Electron
