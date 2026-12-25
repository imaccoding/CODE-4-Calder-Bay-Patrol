// Publishes the version in package.json: builds the installer and puts it on the releases page, where every installed game finds it.
// Before: raise "version" in package.json, describe it in CHANGELOG.md, commit and push. Then: npm run release   (--check only looks whether everything is ready)
import { execFileSync, execSync } from 'node:child_process'; import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const out = (c, ...a) => execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), stop = t => { console.error('หยุด: ' + t); process.exit(1); }, ok = (c, ...a) => { try { return out(c, ...a) || true; } catch { return false; } };
const { version } = JSON.parse(readFileSync('package.json', 'utf8')), tag = 'v' + version;
const notes = readFileSync('CHANGELOG.md', 'utf8').replace(/\r/g, '').split(/^## /m).find(s => s.split('\n')[0].trim() === version)?.split('\n').slice(1).join('\n').trim();
if (!notes) stop(`ยังไม่มีหัวข้อ "## ${version}" ใน CHANGELOG.md`);
if (out('git', 'status', '--porcelain')) stop('มีไฟล์ที่ยังไม่ได้ commit');
out('git', 'fetch', '-q'); const head = out('git', 'rev-parse', 'HEAD'); if (ok('git', 'rev-parse', '@{u}') !== head) stop('ยังไม่ได้ push commit ล่าสุด');
if (!ok('gh', 'auth', 'status')) stop('ยังไม่ได้เข้าสู่ระบบ GitHub ให้รัน gh auth login'); if (ok('gh', 'release', 'view', tag)) stop(`${tag} เผยแพร่ไปแล้ว ให้เพิ่มเลขเวอร์ชันใน package.json`);
const num = v => v.replace(/^v/, '').split('.').map(Number), last = ok('gh', 'release', 'view', '--json', 'tagName', '-q', '.tagName'); if (typeof last === 'string') { const [a, b] = [num(tag), num(last)], i = a.findIndex((n, k) => n !== b[k]); if (i < 0 || a[i] < b[i]) stop(`${tag} ไม่ใหม่กว่า ${last} เกมที่ติดตั้งไว้จะไม่เห็นอัปเดต`); }
if (process.argv.includes('--check')) { console.log(`${tag} พร้อมเผยแพร่`); process.exit(0); }
execSync('npm run dist', { stdio: 'inherit' }); const files = ['release/CODE-4-Setup.exe', 'release/CODE-4-Setup.exe.blockmap', 'release/latest.yml']; for (const f of files) if (!existsSync(f)) stop('ไม่พบ ' + f); if (!readFileSync('release/latest.yml', 'utf8').includes(`version: ${version}`)) stop('latest.yml เป็นของเวอร์ชันอื่น');
mkdirSync('release', { recursive: true }); writeFileSync('release/notes.md', notes + '\n'); execFileSync('gh', ['release', 'create', tag, ...files, '--target', head, '--title', `CODE 4 ${tag}`, '--notes-file', 'release/notes.md', '--latest'], { stdio: 'inherit' });
