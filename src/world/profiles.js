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
