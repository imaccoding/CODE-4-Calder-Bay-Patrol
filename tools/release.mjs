// Publishes the version in package.json: checks that it is ready and sends its tag to GitHub, where .github/workflows/release.yml builds the
// installer, tries it out and puts it on the releases page (with --built, see below). Every installed game finds it there.
// Before: raise "version" in package.json, describe it in CHANGELOG.md, commit and push. Then: npm run release   (--check only looks whether everything is ready)
import { execFileSync } from 'node:child_process'; import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const out = (c, ...a) => execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), stop = t => { console.error('หยุด: ' + t); process.exit(1); }, ok = (c, ...a) => { try { return out(c, ...a) || true; } catch { return false; } };
const built = process.argv.includes('--built'), { version } = JSON.parse(readFileSync('package.json', 'utf8')), tag = 'v' + version;
const notes = readFileSync('CHANGELOG.md', 'utf8').replace(/\r/g, '').split(/^## /m).find(s => s.split('\n')[0].trim() === version)?.split('\n').slice(1).join('\n').trim();
if (!notes) stop(`ยังไม่มีหัวข้อ "## ${version}" ใน CHANGELOG.md`);
if (out('git', 'status', '--porcelain')) stop('มีไฟล์ที่ยังไม่ได้ commit');
out('git', 'fetch', '-q'); const head = out('git', 'rev-parse', 'HEAD'); if (!built && ok('git', 'rev-parse', '@{u}') !== head) stop('ยังไม่ได้ push commit ล่าสุด'); if (built && process.env.GITHUB_REF_NAME !== tag) stop(`tag ${process.env.GITHUB_REF_NAME} ไม่ตรงกับ ${tag} ใน package.json`);
if (!built && !ok('gh', 'auth', 'status')) stop('ยังไม่ได้เข้าสู่ระบบ GitHub ให้รัน gh auth login'); if (ok('gh', 'release', 'view', tag)) stop(`${tag} เผยแพร่ไปแล้ว ให้เพิ่มเลขเวอร์ชันใน package.json`);
const num = v => v.replace(/^v/, '').split('.').map(Number), last = ok('gh', 'release', 'view', '--json', 'tagName', '-q', '.tagName'); if (typeof last === 'string') { const [a, b] = [num(tag), num(last)], i = a.findIndex((n, k) => n !== b[k]); if (i < 0 || a[i] < b[i]) stop(`${tag} ไม่ใหม่กว่า ${last} เกมที่ติดตั้งไว้จะไม่เห็นอัปเดต`); }
if (process.argv.includes('--check')) { console.log(`${tag} พร้อมเผยแพร่`); process.exit(0); }
if (!built) { if (ok('git', 'ls-remote', '--exit-code', '--tags', 'origin', tag)) stop(`ส่ง ${tag} ไปแล้ว ดูความคืบหน้าที่หน้า Actions`); if (!ok('git', 'rev-parse', '-q', '--verify', 'refs/tags/' + tag)) out('git', 'tag', tag); if (out('git', 'rev-parse', tag + '^{commit}') !== head) stop(`tag ${tag} ในเครื่องนี้ชี้ไปที่ commit อื่น`); execFileSync('git', ['push', 'origin', 'refs/tags/' + tag], { stdio: 'inherit' }); console.log(`ส่ง ${tag} แล้ว GitHub กำลังสร้างตัวติดตั้งและจะเผยแพร่เอง: ${out('gh', 'repo', 'view', '--json', 'url', '-q', '.url')}/actions`); process.exit(0); }
// on GitHub: the installer has been built and tried, and lies in release/
const files = ['release/CODE-4-Setup.exe', 'release/CODE-4-Setup.exe.blockmap', 'release/latest.yml']; for (const f of files) if (!existsSync(f)) stop('ไม่พบ ' + f); if (!readFileSync('release/latest.yml', 'utf8').includes(`version: ${version}`)) stop('latest.yml เป็นของเวอร์ชันอื่น');
writeFileSync('release/notes.md', notes + '\n'); execFileSync('gh', ['release', 'create', tag, ...files, '--target', head, '--title', `CODE 4 ${tag}`, '--notes-file', 'release/notes.md', '--latest'], { stdio: 'inherit' });
