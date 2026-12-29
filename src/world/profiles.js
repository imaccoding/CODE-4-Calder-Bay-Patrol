// What sets the eighteen places apart. The city builder reads this: the colours of the walls, and which signs that name a part of the country may hang there.
// tags: sea (a beach town), seafood (near enough the sea for it), andaman (the west coast), phuket, south, old (has an old quarter)
const P = (tags = '', walls) => ({ tags: new Set(tags.split(' ').filter(Boolean)), walls });
export const PLACES = {
  bangkok: P('old'), siam: P(), ayutthaya: P('old'), pattaya: P('sea seafood'), huahin: P('sea seafood'), kanchanaburi: P(), phitsanulok: P(),
  chiangmai: P('old'), chiangrai: P(), korat: P('old'), khonkaen: P(), udon: P(), ubon: P(), surat: P('south seafood'), nakhonsi: P('south seafood old'),
  hatyai: P('south seafood'), phukettown: P('south andaman phuket seafood old', 'pastel'), patong: P('sea south andaman phuket seafood'),
};
const NONE = P();
export const placeOf = id => PLACES[id] || NONE;

/** one speciality of the town, on a sign that hangs nowhere else: [name, sub line, background, ink, kind, trade], as the sign list has them */
export const LOCAL = {
  ayutthaya: ['โรตีสายไหมกรุงเก่า', 'ของฝากอยุธยา', '#f6e3a6', '#7a2414', 1, 'food'],
  huahin: ['หมึกแดดเดียวหัวหิน', 'อาหารทะเลตากแห้ง', '#0e4d6e', '#fff1c2', 1, 'food'],
  kanchanaburi: ['พลอยเมืองกาญจน์', 'นิล · อัญมณีแท้', '#1b1440', '#d9c8ff', 2, 'shop'],
  phitsanulok: ['กล้วยตากบางกระทุ่ม', 'ของฝากพิษณุโลก', '#f2c230', '#4a2605', 0, 'shop'],
  chiangmai: ['ไส้อั่วแคบหมูป้าดวง', 'ของฝากเจียงใหม่', '#6e2a12', '#ffe2a8', 1, 'food'],
  chiangrai: ['ชาดอยแม่สลอง', 'ชาอู่หลง · กาแฟดอย', '#1f4a2c', '#f1e9c8', 1, 'cafe'],
  korat: ['ผัดหมี่โคราชยายน้อย', 'หมี่โคราชแท้ · ส้มตำ', '#a3280f', '#ffe68a', 1, 'food'],
  khonkaen: ['ไก่ย่างเขาสวนกวาง', 'ข้าวเหนียว · ส้มตำ', '#8a3d0c', '#fff0c8', 1, 'food'],
  udon: ['แหนมเนืองเมืองอุดร', 'อาหารเวียดนาม', '#0f5a3a', '#ffe9a0', 1, 'food'],
  ubon: ['หมูยออุบล', 'ของฝากเมืองดอกบัว', '#f7d9e4', '#8c1f4d', 1, 'food'],
  surat: ['ไข่เค็มไชยา', 'ของฝากสุราษฎร์', '#ffe7b0', '#9a3b06', 0, 'shop'],
  nakhonsi: ['เครื่องถมเมืองนคร', 'เครื่องเงิน · ย่านลิเภา', '#141414', '#d9dde2', 2, 'shop'],
  hatyai: ['ไก่ทอดหาดใหญ่', 'ข้าวเหนียว · หอมเจียว', '#b8550c', '#fff6d6', 1, 'food'],
  phukettown: ['โอ้เอ๋วเมืองเก่า', 'ของหวานภูเก็ต', '#d9f1ee', '#0f5f63', 1, 'cafe'],
  patong: ['โรตีแพนเค้กป่าตอง', 'BANANA PANCAKE', '#ffd23f', '#5a1e00', 1, 'food'],
};
/** a few shops of the same trade give way to the town's own (first: where those begin in the list). Chosen by where the shop stands, so that no dice are rolled and every other shop stays as it was */
export function localShop(id, sh, x, z, list, first) { const at = Object.keys(LOCAL).indexOf(id); if (at < 0 || list[sh][5] !== LOCAL[id][5]) return sh; const h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1; return h < (LOCAL[id][5] === 'food' ? .12 : .2) ? first + at : sh; }
/** shop signs (by the name painted on them) that belong to one kind of place only */
const ONLY = { 'กาแฟหน้าหาด': 'sea', 'ครัวชาวเล': 'seafood', 'Andaman Dive Center': 'andaman', 'สปาเครื่องหอมอันดา': 'andaman', 'บะหมี่ฮกเกี้ยนเจ๊หงส์': 'phuket', 'ของฝากคุณแม่จู้': 'phuket', 'ขนมจีนแม่ติ่ง': 'south', 'Old Town Books': 'old' };
export const signFits = (id, name) => !ONLY[name] || placeOf(id).tags.has(ONLY[name]);
/** the shop that stands where sign i of the list was drawn by lot: the same one if it belongs here, otherwise another of the same trade, without drawing again */
export function shopHere(id, i, list) { if (signFits(id, list[i][0])) return i; for (let n = 1, k = i; n < list.length; n++) { k = (k + 7) % list.length; if (list[k][5] === list[i][5] && signFits(id, list[k][0])) return k; } return 0; }
/** the same for a house that is a bar: what was drawn if it fits here, else the cocktail bar next in the list (9) */
export const barHere = (id, i, list) => signFits(id, list[i][0]) ? i : 9;
/** the name board of a hotel: beach and Andaman names stay on their own coasts */
export function hotelSign(id, n) { const t = placeOf(id).tags; return n % 2 ? (t.has('sea') ? 'hotel' : 'hotel4') : (t.has('andaman') ? 'hotel2' : 'hotel3'); }
/** the Tiger Palm club names the town it stands in */
export const clubSub = id => id === 'patong' ? '' : id === 'pattaya' ? 'p' : 'x';
