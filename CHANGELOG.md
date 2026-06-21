# Changelog

Todas as mudanças notáveis do projeto Hive serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.1.0-alpha] - 2026-06-21

### 🎉 Lançamento Inicial

#### Adicionado
- **Chat com IA Local**: Conversa com Gemma 4 (9.6B) e Gemma 3 (4B) via Ollama integrado
- **Streaming token a token**: Respostas em tempo real, palavra por palavra
- **Worker P2P**: Sistema de cessão de processamento ocioso com 4 níveis (Eco, Balanceado, Performance, Máximo)
- **Sistema de Créditos**: Acumule Hive Credits cedendo recursos (UserSeed 3x / DataUser 1x)
- **Identidade Criptográfica**: Ed25519 keypair única por nó, gerada automaticamente
- **Verificação de Modelos**: SHA-256 hash check para garantir integridade dos modelos de IA
- **Monitor de Recursos**: CPU, RAM, temperatura com proteção térmica automática (circuit breaker)
- **UI Dark Mode Premium**: Interface React + TypeScript com design system completo
- **3 Painéis**: Chat, Worker e Créditos com navegação fluida
- **Electron Wrapper**: Aplicativo desktop com Ollama e modelos embutidos
- **Seletor de Modelos**: Troca entre Gemma 4, Gemma 3 e Llama 3.2 no chat
- **Modo Portátil**: Executável sem necessidade de instalação

#### Segurança
- WebSocket restrito a `127.0.0.1` (localhost only)
- Ed25519 para identidade criptográfica
- SHA-256 para verificação de modelos
- Sem coleta de dados, sem telemetria, sem login

#### Arquitetura
- Frontend: React 18 + TypeScript + Zustand + Vite
- Desktop: Electron 31
- Inferência: Ollama (embutido)
- Worker: Python 3.10 + WebSocket + psutil
- Licença: Apache 2.0
