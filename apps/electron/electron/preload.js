/**
 * Hive — Preload Script (Ponte Segura entre UI e Electron)
 * 
 * SEGURANÇA: contextBridge expõe APENAS as funções necessárias ao renderer.
 * O renderer nunca tem acesso direto ao Node.js ou ao sistema.
 */

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('hiveNative', {
  // Controles da janela
  minimize:  () => ipcRenderer.send('window-minimize'),
  maximize:  () => ipcRenderer.send('window-maximize'),
  close:     () => ipcRenderer.send('window-close'),

  // Abre links externos no browser
  openExternal: (url) => ipcRenderer.send('open-external', url),

  // Plataforma atual (para ajustes visuais no Linux/Mac)
  platform: process.platform,
})
