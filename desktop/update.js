// Updates from the releases page: look when the game starts, download when the player says so, install and start again
import { app, net, session } from 'electron';
import updater from 'electron-updater';
const { autoUpdater: U } = updater;

/** release notes arrive as a web page or as plain text: keep the words, one point a line */
const plain = n => String(Array.isArray(n) ? n.map(q => q.note).join('\n') : n || '').replace(/<li[^>]*>\s*(<p>)?/gi, '\n- ').replace(/<h\d[^>]*>/gi, '\n## ').replace(/<br\s*\/?>|<\/(p|h\d|ul|ol|div)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000);

export function startUpdates({ handle, tell, log }) {
  /** phase: off (not installed), idle, checking, none, found, loading, ready, error */
  const s = { phase: app.isPackaged ? 'idle' : 'off', version: '', notes: '', pct: 0, mb: 0, why: '' }, put = o => { Object.assign(s, o); tell('update', s); };
  U.autoDownload = false; U.autoInstallOnAppQuit = true; U.allowDowngrade = false; U.disableWebInstaller = true;
  U.logger = { info: (...a) => log('update', ...a), warn: (...a) => log('update warn', ...a), error: () => {}, debug: () => {} }; // a failure is logged once, in bad()
  U.on('update-available', i => put({ phase: 'found', version: i.version, notes: plain(i.releaseNotes), mb: Math.round((i.files?.[0]?.size || 0) / 1e6), pct: 0 }));
  U.on('update-not-available', () => put({ phase: 'none' }));
  U.on('download-progress', p => put({ phase: 'loading', pct: Math.floor(p.percent) }));
  U.on('update-downloaded', i => put({ phase: 'ready', version: i.version, pct: 100 }));
  const bad = e => { log('update failed', String(e?.message || e).slice(0, 300)); put({ phase: 'error', why: net.isOnline() ? 'ติดต่อเซิร์ฟเวอร์อัปเดตไม่สำเร็จ ลองใหม่อีกครั้งภายหลัง' : 'ไม่ได้ต่ออินเทอร์เน็ต' }); };
  const check = async () => { if (['off', 'checking', 'loading', 'ready'].includes(s.phase)) return s; put({ phase: 'checking' }); try { await U.checkForUpdates(); } catch (e) { bad(e); } return s; };
  handle('update:state', () => s); handle('update:check', check);
  handle('update:get', async () => { if (!s.version || !['found', 'error'].includes(s.phase)) return s; put({ phase: 'loading', pct: 0 }); try { await U.downloadUpdate(); } catch (e) { bad(e); } return s; });
  handle('update:install', async () => { if (s.phase !== 'ready') return; session.defaultSession.flushStorageData(); setTimeout(() => U.quitAndInstall(true, true), 400); });
  if (s.phase !== 'off') { setTimeout(check, 1500); setInterval(() => ['none', 'error'].includes(s.phase) && check(), 4 * 3600e3); }
}
