/**
 * Hive — Processo Principal do Electron
 * 
 * Responsável por:
 * 1. Criar a janela do app sem frame nativo (visual personalizado)
 * 2. Iniciar o worker Python em background quando o app abre
 * 3. Encerrar o worker quando o app fecha
 * 4. Gerenciar atualizações automáticas (futuro)
 * 
 * SEGURANÇA: nodeIntegration=false, contextIsolation=true (padrão seguro Electron)
 */

const { app, BrowserWindow, ipcMain, shell } = require('electron')
const path = require('path')
const { spawn } = require('child_process')

let mainWindow = null
let workerProcess = null

const isDev = !app.isPackaged

// ─── Iniciar Worker Python ────────────────────────────────────────────────────

function startWorker() {
  // Em produção, o worker fica em resources/worker/
  // Em desenvolvimento, usa o caminho relativo ao projeto
  const workerDir = isDev
    ? path.join(__dirname, '..', '..', '..', 'packages', 'worker')
    : path.join(process.resourcesPath, 'worker')

  const workerScript = path.join(workerDir, 'worker.py')

  console.log(`[Hive] Iniciando worker Python: ${workerScript}`)

  workerProcess = spawn('python', [workerScript], {
    cwd: workerDir,
    // SEGURANÇA: worker não herda variáveis de ambiente do usuário
    env: {
      PATH: process.env.PATH,
      PYTHONPATH: workerDir,
      PYTHONIOENCODING: 'utf-8',
      // Sem HOME, USERPROFILE, etc — worker só tem acesso ao que precisa
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  workerProcess.stdout.on('data', (data) => {
    console.log(`[Worker] ${data.toString().trim()}`)
  })

  workerProcess.stderr.on('data', (data) => {
    console.error(`[Worker ERR] ${data.toString().trim()}`)
  })

  workerProcess.on('exit', (code) => {
    console.log(`[Worker] Encerrado com código: ${code}`)
    workerProcess = null
  })
}

function stopWorker() {
  if (workerProcess) {
    console.log('[Hive] Encerrando worker Python...')
    workerProcess.kill('SIGTERM')
    // Força encerramento após 3s se não responder
    setTimeout(() => {
      if (workerProcess) workerProcess.kill('SIGKILL')
    }, 3000)
  }
}

// ─── Criar Janela Principal ───────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    minWidth: 800,
    minHeight: 560,
    frame: false,          // Sem barra de título nativa (usamos a nossa no React)
    titleBarStyle: 'hidden',
    backgroundColor: '#0a0a0f',   // Cor de fundo antes do React carregar (evita flash branco)
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,    // SEGURANÇA: contexto isolado
      nodeIntegration: false,    // SEGURANÇA: sem acesso direto ao Node.js no renderer
      sandbox: false,            // Necessário para o preload funcionar
      webSecurity: true,
    },
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
  })

  // Em dev: carrega do Vite dev server
  // Em produção: carrega do arquivo HTML compilado
  if (isDev) {
    mainWindow.loadURL('http://localhost:1420')
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// ─── IPC — Comunicação Segura UI ↔ Main Process ───────────────────────────────

// Controles da janela (minimize, maximize, fechar) — substitui a barra nativa
ipcMain.on('window-minimize', () => mainWindow?.minimize())
ipcMain.on('window-maximize', () => {
  mainWindow?.isMaximized() ? mainWindow.unmaximize() : mainWindow?.maximize()
})
ipcMain.on('window-close', () => {
  stopWorker()
  mainWindow?.close()
})

// Abre links externos no browser padrão (não na janela do app)
ipcMain.on('open-external', (_, url) => shell.openExternal(url))

// ─── Ciclo de Vida do App ────────────────────────────────────────────────────

let ollamaProcess = null

function startOllama() {
  const ollamaExe = isDev
    ? path.join(__dirname, '..', 'bundled', 'ollama', 'ollama.exe')
    : path.join(process.resourcesPath, 'bundled', 'ollama', 'ollama.exe')
    
  const modelsDir = isDev
    ? path.join(__dirname, '..', 'bundled', 'models')
    : path.join(process.resourcesPath, 'bundled', 'models')

  console.log(`[Hive] Iniciando Ollama embutido: ${ollamaExe}`)
  
  try {
    ollamaProcess = spawn(ollamaExe, ['serve'], {
      env: {
        ...process.env,
        OLLAMA_MODELS: modelsDir,
        OLLAMA_HOST: '127.0.0.1:11434'
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    ollamaProcess.stdout.on('data', (data) => console.log(`[Ollama] ${data.toString().trim()}`))
    ollamaProcess.stderr.on('data', (data) => console.error(`[Ollama ERR] ${data.toString().trim()}`))
    
    ollamaProcess.on('exit', (code) => {
      console.log(`[Ollama] Encerrado com codigo: ${code}`)
      ollamaProcess = null
    })
  } catch (err) {
    console.error('[Hive] Falha ao iniciar Ollama:', err)
  }
}

function stopOllama() {
  if (ollamaProcess) {
    console.log('[Hive] Encerrando Ollama...')
    ollamaProcess.kill('SIGTERM')
    setTimeout(() => { if (ollamaProcess) ollamaProcess.kill('SIGKILL') }, 3000)
  }
}

app.whenReady().then(() => {
  createWindow()

  // Inicia Ollama e o worker em background após 1s (janela já aberta)
  setTimeout(() => {
    startOllama()
    startWorker()
  }, 1000)
})

// Encerra processos quando o app fecha
app.on('before-quit', () => {
  stopWorker()
  stopOllama()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
