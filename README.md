# 🐝 Hive — IA Descentralizada P2P

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078D6?logo=windows)](https://github.com/)
[![Electron](https://img.shields.io/badge/Electron-31-47848F?logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://react.dev/)
[![Ollama](https://img.shields.io/badge/Ollama-Embedded-black?logo=ollama)](https://ollama.com/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

> **Descentralize a dívida térmica da IA.** Ceda processamento ocioso, acumule créditos, use modelos de IA gratuitamente.

---

## 🎯 O que é o Hive?

O Hive é um aplicativo desktop que transforma PCs ociosos numa rede descentralizada de computação para IA — como o **BitTorrent** fez com arquivos, mas para **inferência de modelos de linguagem**.

### Como funciona

```
┌─────────────────────────────────────────────────────────────┐
│                      Hive Desktop App                       │
├──────────┬──────────────────────┬───────────────────────────┤
│  🗨️ Chat │   ⚡ Worker          │   💰 Créditos            │
│          │                      │                           │
│  Gemma 4 │  CPU: ██░░░ 23%     │  Sessão: 142.5 HC        │
│  Gemma 3 │  RAM: ███░░ 45%     │  Taxa: 0.075/s           │
│  Llama 3 │  Temp: 62°C ✅      │  Total: 1,247.3 HC       │
│          │                      │                           │
│  [IA 100%│  [Nível: Eco ▼]     │  UserSeed 🌱 3x bonus    │
│   local] │  [▶ Iniciar Worker] │                           │
└──────────┴──────────────────────┴───────────────────────────┘
```

1. **Instale e abra** → O app já vem com modelos locais (Gemma 4, Gemma 3) prontos para uso
2. **Use o Chat** → Converse com IAs rodando 100% local no seu PC, sem internet
3. **Ative o Worker** → Ceda parte do seu processador ocioso para a rede e ganhe **Hive Credits**
4. **Gaste créditos** → Use os créditos acumulados para acessar modelos maiores via rede P2P

## 🔒 Segurança

| Camada | Proteção |
|---|---|
| **Identidade** | Ed25519 keypair única por nó |
| **Modelos** | SHA-256 hash verification |
| **Rede** | WebSocket somente localhost (`127.0.0.1`) |
| **Privacidade** | Sem login, sem conta, sem telemetria |
| **Recursos** | Monitor térmico com circuit breaker automático |

> **Zero dados pessoais coletados.** Funciona como o Torrent: 100% local, sem servidor central.

## 🏗️ Arquitetura

```
hive/
├── apps/
│   ├── desktop/          # UI React + Vite (Design System dark mode)
│   ├── electron/         # Electron wrapper + Ollama embutido
│   └── server/           # Servidor de coordenação P2P (futuro)
├── packages/
│   └── worker/           # Worker Python (identidade, monitor, P2P)
│       ├── modules/
│       │   ├── identity.py       # Ed25519 keypair management
│       │   ├── model_verify.py   # SHA-256 model integrity check
│       │   └── monitor.py        # CPU/RAM/temp monitor
│       └── worker.py             # WebSocket server principal
├── docs/                 # Documentação técnica
└── bundled/              # Ollama + modelos (não versionado, ~13GB)
```

### Stack Tecnológica

| Camada | Tecnologia | Versão |
|---|---|---|
| **UI** | React + TypeScript + Zustand | 18.x |
| **Build** | Vite | 5.x |
| **Desktop** | Electron | 31.x |
| **Inferência** | Ollama (embutido) | latest |
| **Worker P2P** | Python + WebSocket + psutil | 3.10+ |
| **Criptografia** | Ed25519 via PyNaCl | 1.5+ |
| **Modelos** | Gemma 4 (9.6B), Gemma 3 (4B) | Q4_K_M |

## 🐝 Modos de Uso

| Modo | Quem | Ganha | Como |
|---|---|---|---|
| **UserSeed** 🌱 | Tem modelo local | **3x** créditos | Cede inferência + CPU para a rede |
| **DataUser** 💻 | Sem modelo local | **1x** créditos | Cede CPU/RAM → usa IA da rede |

### Níveis de Cessão de Recursos

| Nível | CPU Max | RAM Max | Ideal para |
|---|---|---|---|
| 🟢 Eco | 25% | 25% | Uso normal do PC |
| 🔵 Balanceado | 50% | 50% | PC em segundo plano |
| 🟡 Performance | 75% | 60% | PC semi-ocioso |
| 🔴 Máximo | 90% | 80% | PC ligado sem uso |

## 🚀 Desenvolvimento

### Pré-requisitos

- Node.js 18+
- Python 3.10+
- [Ollama](https://ollama.com/) (para modelos locais)

### Setup Rápido

```bash
# Clone o repositório
git clone https://github.com/SEU_USUARIO/hive.git
cd hive

# Instale dependências do frontend
cd apps/desktop && npm install

# Instale dependências do Electron
cd ../electron && npm install

# Instale dependências do Worker Python
cd ../../packages/worker
pip install -r requirements.txt

# Baixe um modelo (se não tiver)
ollama pull gemma3:4b
```

### Rodando em Modo Dev

```bash
# Terminal 1 — Ollama
ollama serve

# Terminal 2 — UI (abre em http://localhost:1420)
cd apps/desktop && npm run dev
```

### Gerando o Executável

```bash
cd apps/electron

# Copie Ollama e modelos para bundled/ (veja docs/)
npm run build
npm run pack     # Gera pasta portátil com hive.exe
```

## 🗺️ Roadmap

- [x] Chat local com streaming (Gemma 4 / Gemma 3)
- [x] Worker com monitor de recursos e proteção térmica
- [x] Sistema de créditos (UserSeed / DataUser)
- [x] Identidade criptográfica Ed25519
- [x] Executável portátil Windows (.exe)
- [ ] Rede P2P real com descoberta de nós (libp2p)
- [ ] Marketplace de modelos
- [ ] Builds para macOS e Linux
- [ ] Dashboard de estatísticas da rede
- [ ] Sistema de reputação dos nós
- [ ] Suporte a GPU offloading distribuído

## 🤝 Contribuindo

Leia o [guia de contribuição](CONTRIBUTING.md) para saber como participar.

## 📋 Segurança

Veja nossa [política de segurança](SECURITY.md) para reportar vulnerabilidades.

## 📄 Licença

[Apache 2.0](LICENSE) — Use, modifique e distribua livremente.

---

<p align="center">
  Feito com 🐝 para descentralizar a IA<br>
  <sub>Uma nova era de computação distribuída</sub>
</p>
