# 🤝 Contribuindo com o Hive

Obrigado por considerar contribuir com o Hive! Este projeto é open-source e toda contribuição é bem-vinda.

## Como Contribuir

### 1. Fork e Clone

```bash
git clone https://github.com/SEU_USUARIO/hive.git
cd hive
```

### 2. Configure o Ambiente

```bash
# Frontend (UI React)
cd apps/desktop && npm install

# Electron (Empacotamento)
cd apps/electron && npm install

# Worker Python
cd packages/worker
pip install -r requirements.txt
```

### 3. Rode em Modo Dev

```bash
# Terminal 1 — UI
cd apps/desktop && npm run dev

# Terminal 2 — Ollama (necessário para o chat)
ollama serve
```

### 4. Crie uma Branch

```bash
git checkout -b feature/minha-feature
```

### 5. Faça suas Alterações e Commit

```bash
git add .
git commit -m "feat: descrição clara da mudança"
```

### 6. Abra um Pull Request

Descreva claramente o que foi alterado e por quê.

## Padrões de Commit

Usamos [Conventional Commits](https://www.conventionalcommits.org/):

| Prefixo | Uso |
|---|---|
| `feat:` | Nova funcionalidade |
| `fix:` | Correção de bug |
| `docs:` | Documentação |
| `refactor:` | Refatoração sem mudança funcional |
| `perf:` | Melhoria de performance |
| `security:` | Correção de segurança |

## Regras de Segurança

⚠️ **NUNCA commite:**
- Chaves privadas (`*.pem`, `hive_identity.json`)
- Blobs de modelos (`*.gguf`, `bundled/models/blobs/`)
- Tokens ou senhas

## Estrutura do Projeto

```
hive/
├── apps/
│   ├── desktop/          # UI React + Vite
│   ├── electron/         # Electron wrapper + Ollama embutido
│   └── server/           # Servidor de coordenação P2P
├── packages/
│   └── worker/           # Worker Python (identidade, monitor, P2P)
└── docs/                 # Documentação técnica
```

## Áreas que Precisam de Ajuda

- 🌐 **Rede P2P**: Melhorar o protocolo de descoberta de nós
- 🔒 **Segurança**: Auditoria do sistema de identidade Ed25519
- 🎨 **UI/UX**: Novos temas, animações, responsividade mobile
- 📱 **Multiplataforma**: Builds para macOS e Linux
- 🧪 **Testes**: Testes unitários e de integração
- 📖 **Docs**: Tradução para inglês e outros idiomas

## Código de Conduta

Seja respeitoso. Toda forma de assédio, discriminação ou linguagem ofensiva resultará em banimento.

---

*Junte-se à colmeia! 🐝*
