// The only door between the game and the program around it
const { contextBridge, ipcRenderer } = require('electron'); const s = ipcRenderer.sendSync('start');
if (s) {
  // a career from the old version comes along once, and never over a career that is already here
  if (s.old) { try { if (!localStorage.getItem('code4.save.v10')) for (const k in s.old) if (k.startsWith('code4.')) localStorage.setItem(k, s.old[k]); ipcRenderer.invoke('old-save-taken'); } catch { /* tried again next time */ } }
  const on = k => f => { ipcRenderer.on(k, (_, v) => f(v)); };
  contextBridge.exposeInMainWorld('code4', { version: s.version, isFull: s.full, onFull: on('full'), full: v => ipcRenderer.invoke('full', v), quit: () => ipcRenderer.invoke('quit'), vsync: s.vsync, setVsync: v => ipcRenderer.invoke('vsync', v), restart: () => ipcRenderer.invoke('restart'), update: { state: () => ipcRenderer.invoke('update:state'), check: () => ipcRenderer.invoke('update:check'), get: () => ipcRenderer.invoke('update:get'), install: () => ipcRenderer.invoke('update:install'), on: on('update') } });
}
