# 🐝 Hive — IA Descentralizada P2P

> Descentralize a dívida térmica da IA. Ceda processamento ocioso, acumule créditos, use modelos de IA gratuitamente.

## O que é o Hive?

O Hive é um aplicativo desktop que transforma PCs ociosos em uma rede descentralizada de computação para IA — como o BitTorrent fez com arquivos, mas para inferência de modelos de linguagem.

### 🎯 Como funciona

1. **Instale e abra** → O app já vem com modelos locais (Gemma 4, Gemma 3) prontos para uso
2. **Use o Chat** → Converse com IAs rodando 100% local no seu PC, sem internet
3. **Ative o Worker** → Ceda parte do seu processador ocioso para a rede e ganhe **Hive Credits**
4. **Gaste créditos** → Use os créditos acumulados para acessar modelos maiores via rede P2P

### 🔒 Segurança

- **Ed25519** para identidade criptográfica de cada nó
- **SHA-256** para verificação de integridade dos modelos
- **Somente localhost** — nenhuma porta aberta para a internet
- **Sem login, sem conta** — funciona como o Torrent, 100% local

## Arquitetura

```
hive/
├── apps/
│   ├── desktop/          # UI React + Vite (Design System completo)
│   └── electron/         # Empacotamento Electron + Ollama embutido
├── packages/
│   └── worker/           # Worker Python (P2P, monitor de recursos, identidade)
└── bundled/              # Ollama + modelos (não versionado, ~13GB)
```

### Stack

| Camada | Tecnologia |
|---|---|
| **UI** | React 18 + TypeScript + Zustand |
| **Desktop** | Electron 31 |
| **Inferência** | Ollama (embutido) |
| **Worker P2P** | Python 3.10 + WebSocket |
| **Identidade** | Ed25519 (PyNaCl) |
| **Modelos** | Gemma 4 (9.6B), Gemma 3 (4B) |

## Modos de uso

| Modo | Descrição |
|---|---|
| **UserSeed** 🌱 | Tem modelo local → cede inferência para a rede → ganha 3x mais créditos |
| **DataUser** 💻 | Sem modelo local → cede CPU/RAM → ganha créditos → usa IA da rede |

## Desenvolvimento

```bash
# Instalar dependências
cd apps/desktop && npm install
cd apps/electron && npm install

# Rodar em modo dev
cd apps/desktop && npm run dev    # UI em localhost:1420

# Gerar executável
cd apps/electron && npm run pack  # Gera hive.exe portátil
```

## Licença

Apache 2.0 — Use, modifique e distribua livremente.

---

*Feito com 🐝 para descentralizar a IA.*
