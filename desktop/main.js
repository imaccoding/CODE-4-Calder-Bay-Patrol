// CODE 4 as a Windows program: one window, the game files served from inside the app, saves of the old version, and updates
import { app, BrowserWindow, Menu, dialog, ipcMain, protocol, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startUpdates } from './update.js';
import { oldSave, oldSaveTaken } from './oldsave.js';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', 'dist'), HOME = 'code4://game/index.html';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.json': 'application/json', '.woff2': 'font/woff2', '.ogg': 'audio/ogg' };

app.setAppUserModelId('io.github.imaccoding.code4');
app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics cards
protocol.registerSchemesAsPrivileged([{ scheme: 'code4', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);
Menu.setApplicationMenu(null); // no browser shortcuts: Ctrl+W must not close the game in the middle of a chase

const file = n => join(app.getPath('userData'), n);
const log = (...a) => { try { const f = file('code4.log'); if (existsSync(f) && statSync(f).size > 4e5) writeFileSync(f, ''); appendFileSync(f, `${new Date().toISOString()} ${a.map(q => q?.stack || (typeof q === 'string' ? q : JSON.stringify(q))).join(' ')}\n`); } catch { /* a log must never stop the game */ } };
const view = { full: true, vsync: true, ...(() => { try { return JSON.parse(readFileSync(file('window.json'), 'utf8')); } catch { return {}; } })() };
/* Chromium only takes these when it starts, so a change of the setting needs the game opened again. Without both, frames stay tied to the screen */
if (view.vsync === false) for (const s of ['disable-gpu-vsync', 'disable-frame-rate-limit']) app.commandLine.appendSwitch(s);
const keep = () => { try { writeFileSync(file('window.json'), JSON.stringify(view)); } catch (e) { log('window.json', e); } };

let win = null; const tell = (k, v) => win && !win.isDestroyed() && win.webContents.send(k, v);
const full = v => { if (!win || win.isFullScreen() === v) return; win.setFullScreen(v); };
/** only the game itself may talk to the program around it */
const ours = e => e.senderFrame?.url.startsWith('code4://game/'), handle = (k, f) => ipcMain.handle(k, (e, ...a) => { if (!ours(e)) throw new Error('refused'); return f(...a); });

async function serve(req) {
  try {
    const p = decodeURIComponent(new URL(req.url).pathname), f = normalize(join(root, p.endsWith('/') ? p + 'index.html' : p));
    if (!f.startsWith(root + sep)) return new Response('', { status: 403 });
    return new Response(await readFile(f), { headers: { 'content-type': TYPES[extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' } });
  } catch { return new Response('', { status: 404 }); }
}

function open() {
  win = new BrowserWindow({ width: 1600, height: 900, minWidth: 960, minHeight: 540, show: false, fullscreen: view.full, backgroundColor: '#0b0b0c', title: 'CODE 4', icon: join(here, 'icon.ico'), webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required', devTools: !app.isPackaged } });
  win.once('ready-to-show', () => { if (!view.full) win.maximize(); win.show(); });
  win.on('page-title-updated', e => e.preventDefault());
  for (const v of [true, false]) win.on(v ? 'enter-full-screen' : 'leave-full-screen', () => { view.full = v; keep(); tell('full', v); });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && !k.isAutoRepeat && (k.key === 'F11' || (k.key === 'Enter' && k.alt))) { e.preventDefault(); full(!win.isFullScreen()); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('code4://game/')) e.preventDefault(); });
  win.webContents.on('render-process-gone', (_, d) => { log('renderer gone', d); if (d.reason === 'clean-exit') return; const n = dialog.showMessageBoxSync(win, { type: 'error', title: 'CODE 4', message: 'เกมหยุดทำงาน', detail: 'ถ้าเกิดซ้ำ ลองอัปเดตไดรเวอร์การ์ดจอ หรือลดคุณภาพภาพในหน้าตั้งค่า', buttons: ['เปิดเกมใหม่', 'ปิด'], noLink: true }); if (n === 0) win.reload(); else app.quit(); });
  win.on('closed', () => { win = null; });
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    protocol.handle('code4', serve);
    const old = await oldSave(file('old-save.json'), log); // null when there is nothing to bring over
    ipcMain.on('start', e => { e.returnValue = ours(e) ? { version: app.getVersion(), full: view.full, vsync: view.vsync !== false, old } : null; });
    handle('old-save-taken', () => oldSaveTaken(file('old-save.json'), log)); handle('full', v => full(!!v)); handle('quit', () => app.quit());
    handle('vsync', v => { view.vsync = !!v; keep(); }); handle('restart', () => { log('restart'); app.relaunch(); app.quit(); });
    startUpdates({ handle, tell, log }); open(); log('start', app.getVersion());
  });
}
