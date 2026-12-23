// Lists every spoken Thai line in the game source, with its speaker context. Used to build public/assets/vo.
import { readFileSync, writeFileSync } from 'node:fs'; import { parseAst } from 'rolldown/parseAst';
const TH = /[\u0E00-\u0E7F]/; const out = []; const files = process.argv.slice(3);
const NOT = new Set(['learn', 'mark', 'label', 'sub', 'toast', 'fade', 'facts', 'title', 'note', 'th', 'brief', 'checks', 'found', 'when']);
for (const f of files) {
  const src = readFileSync(f, 'utf8'); const ast = parseAst(src, { lang: 'js' }); const line = p => src.slice(0, p).split('\n').length;
  const raw = n => n.type === 'Literal' ? n.value : n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? '${' + src.slice(n.expressions[i].start, n.expressions[i].end) + '}' : '')).join('');
  const collect = (n, ctx) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(x => collect(x, ctx)); if ((n.type === 'Literal' && typeof n.value === 'string' && TH.test(n.value)) || (n.type === 'TemplateLiteral' && n.quasis.some(q => TH.test(q.value.cooked)))) { out.push({ f: f.split(/[\\/]/).pop(), l: line(n.start), ...ctx, t: raw(n) }); return; } if (n.type === 'CallExpression') { const nm = n.callee.property?.name || n.callee.name; if (nm === 'replace' || nm === 'replaceAll') return collect(n.callee.object, ctx); if (['say', 'me', 'line', 'mark', 'learn', 'toast', 'fade', 'dispatch', 'unit', 'clue', 'sub'].includes(nm)) return walk(n, ctx); } if (n.type === 'Property' && NOT.has(n.key.name || n.key.value)) return walk(n.value, ctx); for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end') collect(n[k], ctx); };
  const walk = (n, ctx = {}) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { return n.forEach(x => walk(x, ctx)); }
    if (n.type === 'CallExpression') { const c = n.callee, nm = c.property?.name || c.name, A = n.arguments, ob = c.object ? src.slice(c.object.start, c.object.end) : '';
      if ((nm === 'ask' || nm === 'calm') && !c.object && A.length >= 3) { const id = src.slice(A[0].start, A[0].end).slice(0, 14); const o = A[3]; const ln = o?.properties?.find(p => p.key?.name === 'line'); const act = o?.properties?.some(p => p.key?.name === 'act'); if (!act) collect(ln ? ln.value : A[1], { r: ctx.r, w: 'Q:' + id }); collect(A[2], { r: ctx.r, w: 'A:' + id }); for (const p of o?.properties || []) if (p.key?.name !== 'line') walk(p.value, ctx); return; }
      if (nm === 'say' && ob !== 'audio' && ob !== 'fto' && A.length >= 2) { collect(A[1], { r: src.slice(A[0].start, A[0].end), w: 'say' }); return A.slice(2).forEach(x => walk(x, ctx)); }
      if (nm === 'say' && ob === '' ) { collect(A[0], { r: '?', w: 'say1' }); return; }
      if (nm === 'me' && ob !== 'radio') { collect(A[0], { r: 'ME', w: 'me' }); return; }
      if (nm === 'sub' && ob === 'hud') { collect(A[1], { r: src.slice(A[0]?.start, A[0]?.end), w: 'hudsub' }); return; }
      if (nm === 'line' && ob === 'dlg') { collect(A[1], { r: src.slice(A[0].start, A[0].end), w: 'dlgline' }); return; } }
    if (n.type === 'ArrayExpression' && n.elements.length >= 3 && n.elements[0]?.type === 'Literal' && /^[a-z0-9]+$/i.test(n.elements[0].value) && n.elements.length <= 4 && ctx.top) { const [i, q, a, o] = n.elements; const ln = o?.properties?.find(p => p.key?.name === 'line'); if (!o?.properties?.some(p => p.key?.name === 'act')) collect(ln ? ln.value : q, { r: ctx.r, w: 'Q:' + i.value }); collect(a, { r: ctx.r, w: 'A:' + i.value }); return; }
    if (n.type === 'Property') { const k = n.key.name || n.key.value; if (k === 'topics') { for (const p of n.value.properties || []) walk(p.value, { r: p.key.name || p.key.value, top: 1 }); return; } if (['onArrest', 'refuseId', 'confess', 'line'].includes(k)) { collect(n.value, { r: ctx.r, w: k }); return; } return walk(n.value, ctx); }
    if (n.type === 'AssignmentExpression') { const m = src.slice(n.left.start, n.left.end); if (/\.(onArrest|refuseId|confess)$/.test(m)) { collect(n.right, { r: m, w: 'set' }); return; } }
    for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k], ctx); };
  walk(ast.body);
}
writeFileSync(process.argv[2], JSON.stringify(out, null, 0)); const u = new Set(out.map(o => o.t)); console.log(out.length, 'lines', u.size, 'unique', [...u].reduce((a, t) => a + t.length, 0), 'chars', out.filter(o => o.t.includes('${')).length, 'with templates');
