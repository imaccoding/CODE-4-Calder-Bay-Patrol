// Up to 1.2.1 the game ran in a window of Edge or Chrome with a profile of its own. That browser reads the career out of a copy of the profile, once; the original is left alone
import { app } from 'electron';
import { createServer } from 'node:http'; import { spawn, execFile } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { basename, join } from 'node:path';
const PORT = 5190, SKIP = new Set(['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GrShaderCache', 'ShaderCache', 'GraphiteDawnCache', 'Service Worker', 'component_crx_cache', 'extensions_crx_cache', 'LOCK', 'lockfile', 'SingletonLock']);
const reg = k => new Promise(ok => execFile('reg.exe', ['query', k, '/ve'], { windowsHide: true }, (e, out) => ok(e ? '' : /REG_\w+\s+(.+?)\s*$/m.exec(out)?.[1].replace(/^"|"$/g, '') || '')));
async function browser() { for (const n of ['msedge.exe', 'chrome.exe']) for (const h of ['HKCU', 'HKLM']) { const p = await reg(`${h}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${n}`); if (p && existsSync(p)) return p; } return ''; }
/** the storage belongs to the address the old game was served from, so a page has to stand there for a moment */
const ask = (exe, dir) => new Promise((ok, no) => {
  let p = null; const end = (f, v) => { clearTimeout(t); web.close(); web.closeAllConnections?.(); if (p?.pid) execFile('taskkill.exe', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }, () => f(v)); else f(v); }, t = setTimeout(() => end(no, new Error('no answer')), 20000);
  const web = createServer((q, r) => { if (q.method === 'POST' && q.url === '/save') { let b = ''; q.on('data', d => { b += d; if (b.length > 2e7) q.destroy(); }); q.on('end', () => { r.end(); try { end(ok, JSON.parse(b)); } catch (e) { end(no, e); } }); return; } r.writeHead(200, { 'content-type': 'text/html' }).end("<script>fetch('/save',{method:'POST',body:JSON.stringify({...localStorage})})</script>"); });
  web.on('error', e => end(no, e)); web.listen(PORT, '127.0.0.1', () => { p = spawn(exe, ['--headless=new', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu', `http://localhost:${PORT}/`], { windowsHide: true, stdio: 'ignore' }); p.on('error', e => end(no, e)); });
});
/** note: a file that says how far this got. { done } when there is nothing left to do, { data } while the game has not taken it yet */
export async function oldSave(note, log) {
  const from = join(process.env.LOCALAPPDATA || '', 'CODE 4 Save'); let n = {}; try { n = JSON.parse(readFileSync(note, 'utf8')); } catch { /* first start */ } if (n.done) return null; if (n.data) return n.data;
  if ((n.tries || 0) >= 3 || !existsSync(join(from, 'Default'))) return null; const tmp = mkdtempSync(join(app.getPath('temp'), 'code4-'));
  try {
    const exe = await browser(); if (!exe) throw new Error('no browser'); cpSync(join(from, 'Default'), join(tmp, 'Default'), { recursive: true, filter: f => !SKIP.has(basename(f)) }); if (existsSync(join(from, 'Local State'))) cpSync(join(from, 'Local State'), join(tmp, 'Local State'));
    const all = await ask(exe, tmp), data = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('code4.'))); log('old save', Object.keys(data)); if (!Object.keys(data).length) { writeFileSync(note, JSON.stringify({ done: 1 })); return null; } writeFileSync(note, JSON.stringify({ data })); return data;
  } catch (e) { log('old save failed', e); writeFileSync(note, JSON.stringify({ tries: (n.tries || 0) + 1 })); return null; }
  finally { try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { log('old save copy', e); } }
}
export const oldSaveTaken = (note, log) => { try { writeFileSync(note, JSON.stringify({ done: 1 })); log('old save taken'); } catch (e) { log('old save note', e); } };
