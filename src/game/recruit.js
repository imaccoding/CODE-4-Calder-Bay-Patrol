// Before the badge: somebody who wants to join. The announcement, the papers, a good turn, a training run, the application for one line of work,
// then exam day at the station (written, record check, fitness, interview) and a year at the police school. Only after that: which watch.
// Modelled on the real entry for police non-commissioned officers (written paper of six subjects, documents and fingerprints, fitness, interview, medical), shortened to play
import { G, on } from '../core/ctx.js'; import { rnd, clamp, dist2, baht, el } from '../core/util.js'; import { audio } from '../core/audio.js'; import { hud, root } from '../ui/hud.js'; import { pick, dlg } from '../ui/dialog.js'; import { career, TRACKS } from './career.js'; import { WATCH } from './shift.js'; import { home } from './home.js'; import { free } from './free.js'; import { fto } from './fto.js'; import { interiors, slide } from '../world/interiors.js'; import { HOME, STATION, HOSPITAL, pois, hub } from '../world/hub.js'; import { OFFICERS } from './units.js'; import { groundH } from '../world/layout.js';

export const FEE = 575, COPY = 60, CERT = 150, PASS = 6;
export const blankCiv = () => ({ step: 'notice', docs: {}, fails: 0, day: 0 });
const civ = () => career.d.civ;
const DOCS = [['house', 'บัตรประชาชน ทะเบียนบ้าน และวุฒิ ม.6 (ลิ้นชักข้างเตียง)'], ['copy', `ถ่ายเอกสารและรูปติดบัตร ${COPY} ฿ (ร้านสะดวกซื้อ)`], ['medical', `ใบรับรองแพทย์ ${CERT} ฿ (โรงพยาบาล)`]];

// ------------------------------------------------------------------ the written paper: the right answer is written first, and shuffled when asked
const Q = {
  ability: [['ตัวเลขถัดไปคือข้อใด  2, 6, 12, 20, 30, …', ['42', '40', '36', '44']], ['รถวิ่งด้วยความเร็วคงที่ 60 กม./ชม. เป็นเวลา 20 นาที ได้ระยะทางเท่าใด', ['20 กม.', '12 กม.', '30 กม.', '60 กม.']], ['สินค้าราคา 500 บาท ลดราคาร้อยละ 20 เหลือราคาเท่าใด', ['400 บาท', '480 บาท', '380 บาท', '450 บาท']], ['ผู้ผ่านการฝึกทุกคนสวมเครื่องแบบได้ สมชายผ่านการฝึกแล้ว ข้อใดสรุปได้', ['สมชายสวมเครื่องแบบได้', 'ผู้สวมเครื่องแบบทุกคนชื่อสมชาย', 'สมชายยังไม่ผ่านการฝึก', 'สรุปไม่ได้']]],
  thai: [['ข้อใดสะกดถูกต้อง', ['อนุญาต', 'อนุญาติ', 'อนุยาต', 'อณุญาต']], ['ข้อใดสะกดถูกต้อง', ['สังเกต', 'สังเกตุ', 'สังเกด', 'สังเกตร']], ['ข้อใดสะกดถูกต้อง', ['กะเพรา', 'กระเพรา', 'กะเพา', 'กระเพา']], ['“ผู้ต้องหา” ตามกฎหมายวิธีพิจารณาความอาญา หมายถึง', ['ผู้ถูกกล่าวหาว่ากระทำความผิด แต่ยังไม่ถูกฟ้องต่อศาล', 'ผู้ถูกฟ้องต่อศาลแล้ว', 'ผู้ที่ศาลพิพากษาว่าผิด', 'ผู้เสียหายในคดี']]],
  english: [['She ___ to the police station yesterday.', ['went', 'go', 'goes', 'going']], ['The word “suspect” in a police report means', ['ผู้ต้องสงสัย', 'พยาน', 'ผู้เสียหาย', 'ผู้พิพากษา']], ['“Witness” means', ['พยาน', 'ผู้ร้าย', 'ทนายความ', 'หลักฐาน']], ['Please show me your driving ___.', ['licence', 'permit to park', 'passport', 'receipt']]],
  computer: [['ข้อใดเป็นรหัสผ่านที่ปลอดภัยที่สุด', ['ยาว ผสมตัวอักษร ตัวเลข และสัญลักษณ์ ไม่ซ้ำกับที่อื่น', 'วันเดือนปีเกิด', '12345678', 'ชื่อเล่นตามด้วยเลข 1']], ['ได้รับอีเมลอ้างว่าเป็นธนาคาร ขอรหัสผ่านผ่านลิงก์ ควรทำอย่างไร', ['ไม่กดลิงก์ และตรวจสอบกับธนาคารทางช่องทางที่รู้จัก', 'รีบกรอกก่อนบัญชีถูกระงับ', 'ส่งต่อให้เพื่อนช่วยกรอก', 'ตอบกลับพร้อมรหัสผ่าน']], ['โปรแกรมใดเหมาะกับการทำตารางคำนวณ', ['Microsoft Excel', 'Microsoft Word', 'Paint', 'Notepad']], ['ปุ่มลัดสำหรับคัดลอกข้อความคือ', ['Ctrl + C', 'Ctrl + V', 'Ctrl + Z', 'Ctrl + P']]],
  law: [['บุคคลบรรลุนิติภาวะเมื่ออายุครบกี่ปี (ไม่นับกรณีสมรส)', ['20 ปีบริบูรณ์', '18 ปีบริบูรณ์', '15 ปีบริบูรณ์', '25 ปีบริบูรณ์']], ['ผู้มีสัญชาติไทยต้องมีบัตรประจำตัวประชาชนตั้งแต่อายุเท่าใด', ['7 ปีบริบูรณ์', '15 ปีบริบูรณ์', '18 ปีบริบูรณ์', '1 ปีบริบูรณ์']], ['เก็บกระเป๋าเงินที่คนทำหล่นได้ แล้วเอาเป็นของตน มีความผิดหรือไม่', ['ผิดฐานยักยอกทรัพย์สินหาย', 'ไม่ผิด ใครเจอเป็นของคนนั้น', 'ผิดเฉพาะเมื่อเงินเกินหมื่นบาท', 'ผิดเฉพาะกฎระเบียบของเทศบาล']], ['ขับขี่รถจักรยานยนต์ ใครต้องสวมหมวกนิรภัย', ['ทั้งผู้ขับขี่และผู้โดยสาร', 'เฉพาะผู้ขับขี่', 'เฉพาะบนทางหลวง', 'เฉพาะเวลากลางคืน']]],
  society: [['ประเทศใดเข้าเป็นสมาชิกอาเซียนลำดับที่ 11', ['ติมอร์-เลสเต', 'ปาปัวนิวกินี', 'บังกลาเทศ', 'ศรีลังกา']], ['ผู้กระทำผิดยื่นเงินให้เพื่อไม่ให้ดำเนินคดี เจ้าหน้าที่ควรทำอย่างไร', ['ปฏิเสธ บันทึกไว้ และรายงานผู้บังคับบัญชา', 'รับไว้ถ้าจำนวนไม่มาก', 'รับแล้วนำไปบริจาค', 'รับแต่ยังดำเนินคดี']], ['ประชาชนมาขอความช่วยเหลือขณะคุณกำลังจะกลับบ้าน ข้อใดเหมาะสมที่สุด', ['ช่วยเบื้องต้นและส่งต่อให้ผู้รับผิดชอบจนเรียบร้อย', 'บอกให้มาใหม่พรุ่งนี้', 'ทำเป็นไม่ได้ยิน', 'ให้เบอร์โทรแล้วเดินออกไป']], ['การไหว้ผู้ใหญ่เป็นตัวอย่างของสิ่งใด', ['มารยาทตามวัฒนธรรมไทย', 'กฎหมายอาญา', 'ระเบียบจราจร', 'ข้อบังคับของอาเซียน']]],
};
const LINE = {
  suppress: [['ตำรวจจับโดยไม่มีหมายจับได้ในกรณีใด', ['พบผู้กระทำความผิดซึ่งหน้า', 'มีคนโทรมาบอกว่าไม่ชอบหน้าเขา', 'ผู้ต้องสงสัยแต่งตัวแปลก', 'ทุกกรณีถ้าสงสัย']], ['เมื่อจับกุม ต้องแจ้งอะไรแก่ผู้ถูกจับ', ['ข้อกล่าวหาและสิทธิของผู้ถูกจับ', 'ไม่ต้องแจ้งอะไร', 'เฉพาะชื่อผู้จับ', 'อัตราโทษของทุกคดี']], ['ได้รับแจ้งคนร้ายมีอาวุธอยู่ในร้าน สิ่งแรกที่ควรทำ', ['ขอกำลังเสริม หาที่กำบัง และประเมินสถานการณ์', 'วิ่งเข้าไปคนเดียวทันที', 'ยิงขู่หน้าร้าน', 'รอจนคนร้ายกลับไปเอง']], ['ยาบ้า (เมทแอมเฟตามีน) เป็นยาเสพติดให้โทษประเภทใด', ['ประเภท 1', 'ประเภท 3', 'ประเภท 4', 'ประเภท 5']]],
  traffic: [['สัญญาณไฟจราจรสีเหลืองอำพันหมายถึง', ['เตรียมหยุดรถก่อนถึงเส้น', 'เร่งให้พ้นแยก', 'เลี้ยวได้ทุกทิศ', 'ไฟเสีย']], ['ห้ามจอดรถในระยะกี่เมตรจากทางม้าลาย', ['3 เมตร', '1 เมตร', '10 เมตร', '20 เมตร']], ['เกินปริมาณแอลกอฮอล์ในเลือดเท่าใด ผู้ขับขี่ทั่วไปถือว่าเมาสุรา', ['50 มิลลิกรัมเปอร์เซ็นต์', '80 มิลลิกรัมเปอร์เซ็นต์', '100 มิลลิกรัมเปอร์เซ็นต์', '150 มิลลิกรัมเปอร์เซ็นต์']], ['ถึงที่เกิดเหตุรถชนมีผู้บาดเจ็บ สิ่งแรกที่ควรทำ', ['กั้นที่เกิดเหตุกันชนซ้ำ ช่วยผู้บาดเจ็บ และเรียก 1669', 'ย้ายรถออกก่อนแล้วค่อยดูคน', 'ถ่ายรูปลงโซเชียล', 'รอประกันภัยมาถึง']]],
  invest: [['ถึงที่เกิดเหตุงัดบ้าน สิ่งแรกที่ควรทำ', ['กั้นพื้นที่และรักษาพยานหลักฐาน', 'เก็บกวาดให้เจ้าของบ้าน', 'จับต้องของดูว่ามีอะไรหาย', 'กลับไปเขียนรายงานจากความจำ']], ['พบรอยนิ้วมือแฝงบนกระจก ควรทำอย่างไร', ['ไม่แตะต้อง แจ้งเจ้าหน้าที่พิสูจน์หลักฐานมาเก็บ', 'ใช้ผ้าเช็ดเพื่อดูให้ชัด', 'แกะกระจกถือไปด้วยมือเปล่า', 'ถ่ายรูปแล้วปล่อยให้ล้าง']], ['ห่วงโซ่พยานหลักฐาน หมายถึง', ['บันทึกว่าใครถือของกลางเมื่อใดตลอดเส้นทาง', 'โซ่ที่ใช้ล็อกของกลาง', 'รายชื่อผู้ต้องหาหลายคน', 'ลำดับชั้นของตำรวจ']], ['ได้ภาพกล้องวงจรปิดจากร้าน ควรทำอย่างไร', ['ทำสำเนา บันทึกเวลาและผู้ให้ แล้วเก็บต้นฉบับไว้', 'ส่งเข้ากลุ่มแชตให้ช่วยกันดู', 'ตัดต่อเฉพาะช่วงที่สำคัญแล้วลบที่เหลือ', 'ดูแล้วเล่าให้ฟังก็พอ']]],
  community: [['พบเด็กหลงทางร้องไห้ในตลาด ควรทำอย่างไร', ['อยู่กับเด็กในที่เปิดเผย สอบถาม และประสานประกาศหาผู้ปกครอง', 'พาเด็กกลับไปบ้านตัวเอง', 'ให้เงินแล้วให้เดินหาเอง', 'บอกให้รอตรงนั้นคนเดียว']], ['ผู้สูงอายุกำลังถูกแก๊งคอลเซ็นเตอร์หลอกให้โอนเงิน ควรแนะนำอะไรก่อน', ['หยุดโอน และโทรสายด่วน 1441 เพื่ออายัดบัญชี', 'โอนน้อยๆ ไปก่อนเพื่อลองดู', 'ให้รหัสกับคนในสายจะได้ตรวจสอบ', 'ปิดเรื่องไว้ไม่ให้ลูกหลานรู้']], ['ชาวบ้านร้องเรียนเพื่อนบ้านเสียงดังกลางดึก ข้อใดเหมาะสม', ['ไปพูดคุยตักเตือนอย่างสุภาพและรับฟังทั้งสองฝ่าย', 'บุกเข้าบ้านยึดเครื่องเสียง', 'บอกให้ทนไปก่อน', 'จับกุมทันทีโดยไม่พูดคุย']], ['หัวใจของงานชุมชนสัมพันธ์คือ', ['ร่วมมือกับประชาชนป้องกันเหตุก่อนเกิด', 'จับกุมให้ได้มากที่สุด', 'อยู่ในสถานีรอรับแจ้ง', 'ตั้งด่านทุกซอย']]],
};
const TALK = {
  why: ['ทำไมถึงอยากเป็นตำรวจ', [['อยากช่วยให้คนแถวบ้านอยู่อย่างปลอดภัย', 1], ['อยากมีคนเกรงใจ', 0], ['เงินเดือนกับสวัสดิการมั่นคงดีครับ อย่างอื่นค่อยว่ากัน', 0]]],
  friend: ['ถ้าเห็นรุ่นพี่รับเงินจากคนทำผิด คุณจะทำอย่างไร', [['ไม่ร่วมด้วย และรายงานผู้บังคับบัญชา', 1], ['ทำเป็นไม่เห็น เดี๋ยวอยู่ยาก', 0], ['ขอส่วนแบ่งเท่าๆ กัน', 0]]],
  suppress: ['ตามคนร้ายอยู่แล้วคนร้ายวิ่งเข้าตลาดคนแน่น คุณจะทำอย่างไร', [['แจ้งวิทยุ ตามโดยระวังประชาชน ไม่ใช้อาวุธในฝูงชน', 1], ['ยิงสกัดก่อนหนีหาย', 0], ['เลิกตาม ถือว่าจบ', 0]]],
  traffic: ['เจอญาติตัวเองขับรถฝ่าไฟแดง คุณจะทำอย่างไร', [['ดำเนินการเหมือนคนอื่น หรือให้คู่ตรวจเป็นผู้ดำเนินการ', 1], ['โบกให้ผ่านไป', 0], ['ดุแรงๆ แล้วปล่อย', 0]]],
  invest: ['ผู้เสียหายเร่งให้จับคนที่เขาสงสัย แต่ยังไม่มีหลักฐาน คุณจะทำอย่างไร', [['อธิบายขั้นตอน รวบรวมหลักฐานก่อน และติดต่อกลับ', 1], ['จับตามที่เขาบอกไปก่อน', 0], ['บอกว่าหมดหวังแล้ว', 0]]],
  community: ['ประชาชนในชุมชนไม่ไว้ใจตำรวจ คุณจะเริ่มจากอะไร', [['ลงพื้นที่ฟังปัญหา และทำเรื่องเล็กที่รับปากให้สำเร็จ', 1], ['ติดป้ายประชาสัมพันธ์ก็พอ', 0], ['ตั้งด่านให้เห็นว่าตำรวจเอาจริง', 0]]],
};

/** ten questions: one of each subject, three of the chosen line, one more at random */
export function paper(track) { const main = Object.values(Q).map(L => rnd.pick(L)), more = rnd.pick(Object.values(Q).flat().filter(q => !main.includes(q))); return rnd.shuffle([...main, ...rnd.shuffle(LINE[track]).slice(0, 3), more]); }

/** a place in the station's own yard, given the way the yard is drawn */
const yard = (x, z) => { const s = STATION.site; return { x: s.x + x * s.c + z * s.s, z: s.z - x * s.s + z * s.c, yaw: s.yaw }; };
/** the nearest convenience shop to home, or any shop at all */
const shop = () => { const near = L => L.sort((a, b) => dist2(a.x, a.z, HOME.x, HOME.z) - dist2(b.x, b.z, HOME.x, HOME.z))[0]; const S = pois.filter(p => p.type === 'shop'); return near(S.filter(p => p.kind === 'mart')) || near(S) || { ...HOME.exit, shop: 'ร้านหน้าปากซอย' }; };

export const recruit = {
  gen: 0, run: null, box: null, props: [],
  get on() { return !!civ(); },
  // ------------------------------------------------------------- where things are and what is next
  wallet() { return { x: HOME.exit.x + Math.cos(HOME.exit.yaw) * 3.2, z: HOME.exit.z - Math.sin(HOME.exit.yaw) * 3.2 }; },
  obj() {
    const c = civ(); if (!c || this.run || this.sitting) return; const inHome = G.place === 'home', R = interiors.sets.home; const at = (w, i) => inHome ? i ? { x: R.ox + i[0], z: R.oz + i[1], y: 0, place: 'home' } : { x: R.ox + 9, z: R.oz + 2.2, y: 0, place: 'home' } : w;
    const O = (t, d, a, list) => hud.objective({ t, d, at: a, list });
    if (c.step === 'notice') return O('อยากเป็นตำรวจ', 'อ่านประกาศรับสมัครที่โน้ตบุ๊ก', inHome ? at(null, [5.15, 4.85]) : { ...HOME.door, addr: 'บ้านพัก' });
    if (c.step === 'docs') { const n = DOCS.filter(([k]) => c.docs[k]).length, k = DOCS.find(([k]) => !c.docs[k])?.[0]; const s = shop(); return O(`เตรียมเอกสารสมัคร (${n}/3)`, 'ครบแล้วจึงสมัครได้', k === 'house' ? at({ ...HOME.door, addr: 'บ้านพัก' }, [1, 4.55]) : k === 'copy' ? at({ x: s.x, z: s.z, addr: s.shop || 'ร้านค้า' }) : at({ x: HOSPITAL.x, z: HOSPITAL.z, addr: HOSPITAL.th }), () => DOCS.map(([k, t]) => [t, !!c.docs[k]])); }
    if (c.step === 'deed') { const w = this.wallet(); return c.wallet ? O('พลเมืองดี', 'นำกระเป๋าสตางค์ไปส่งที่สถานีตำรวจ', at({ ...STATION.door, addr: 'สถานีตำรวจ' + hub.r.th })) : O('พลเมืองดี', 'มีอะไรตกอยู่ริมถนนหน้าบ้าน', at({ x: w.x, z: w.z, addr: 'ริมถนนหน้าบ้าน' })); }
    if (c.step === 'train') return O('ซ้อมร่างกาย', 'วิ่ง 300 เมตร ที่ลานสถานีตำรวจ · กด Shift เพื่อวิ่ง เหนื่อยแล้วปล่อยให้หายหอบก่อน', at({ ...yard(-18, -16), addr: 'ลานสถานีตำรวจ' }));
    if (c.step === 'apply') return O('สมัครสอบ', `เลือกสายงานและสมัครที่โน้ตบุ๊ก · ค่าสมัคร ${FEE} ฿`, inHome ? at(null, [5.15, 4.85]) : { ...HOME.door, addr: 'บ้านพัก' });
    if (c.step === 'exam') return G.day < c.day ? O('รอรอบสอบหน้า', `${TRACKS[c.track].th} · สอบได้อีกครั้งพรุ่งนี้ ระหว่างนี้อ่านหนังสือหรือซ้อมวิ่ง`, null) : O('สอบเข้าตำรวจ', `${TRACKS[c.track].th} · ไปที่สถานีตำรวจ`, at({ ...STATION.door, addr: 'สถานีตำรวจ' + hub.r.th }));
  },
  to(step) { civ().step = step; audio.ui('up'); career.save(); this.obj(); },
  doc(k, text) { const c = civ(); if (c.step !== 'docs' || c.docs[k]) return; c.docs[k] = 1; audio.hit('paper'); hud.toast(text, 'good'); if (DOCS.every(([q]) => c.docs[q])) { hud.toast('เอกสารครบแล้ว', 'good'); return this.to('deed'); } career.save(); this.obj(); },
  // ------------------------------------------------------------- at home
  homeSpots(s) { if (!civ()) return; s(1.1, 4.55, 'ค้นลิ้นชักหาเอกสาร', () => this.doc('house', 'เจอบัตรประชาชน ทะเบียนบ้าน และใบ ปพ. ชั้น ม.6'), { r: 1.2, pr: -1, when: () => civ()?.step === 'docs' && !civ().docs.house }); },
  async laptop() {
    const c = civ(), d = career.d; const id = await pick('โน้ตบุ๊ก', [
      { id: 'read', t: 'ประกาศรับสมัครนักเรียนนายสิบตำรวจ', s: c.step === 'notice' ? 'อ่านให้จบก่อนเตรียมตัว' : 'อ่านอีกครั้ง' },
      c.step === 'apply' ? { id: 'apply', t: `สมัครสอบออนไลน์ · ${FEE} ฿`, s: 'เลือกสายงานที่ต้องการ' } : null,
      { id: 'study', t: `อ่านหนังสือสอบ (${Math.round((d.study || 0) * 100)}%)`, s: '90 นาที · มีข้อสอบฝึกหนึ่งข้อ' },
      d.bills ? { id: 'bill', t: `จ่ายบิลค้าง ${baht(d.bills)}`, s: `เงินในบัญชี ${baht(d.money)}` } : null,
    ].filter(Boolean));
    if (id === 'read') { await pick('ประกาศรับสมัคร', [{ id: 1, t: 'รับทราบ' }], { lead: 'รับบุคคลวุฒิ ม.6 หรือ ปวช. อายุ 18–27 ปี · สอบข้อเขียน 6 วิชา (ความสามารถทั่วไป ภาษาไทย ภาษาอังกฤษ คอมพิวเตอร์ กฎหมาย สังคมและจริยธรรม) · ส่งเอกสารและตรวจประวัติ · ทดสอบสมรรถภาพ · สัมภาษณ์ · ตรวจร่างกาย · ผ่านแล้วเรียนโรงเรียนตำรวจ 12 เดือน จบเป็น ส.ต.ต.' }); if (c.step === 'notice') { this.to('docs'); } return; }
    if (id === 'apply') return this.apply();
    if (id === 'study') { const q = rnd.pick(Object.values(Q).flat()); const ok = await this.ask(q, 'ข้อสอบฝึก'); hud.toast(ok ? 'ถูกต้อง' : `ยังไม่ถูก · คำตอบคือ “${q[1][0]}”`, ok ? 'good' : 'warn', 5); d.study = Math.min(1, (d.study || 0) + .25); return home.pass(90, 'คุณไล่อ่านทีละวิชา จดสรุปไว้หน้าตู้เย็น', { fatigue: .04, stress: .01 }); }
    if (id === 'bill') { if (!career.spend(d.bills, 'บิลประจำสัปดาห์')) return; d.bills = 0; career.save(); }
  },
  async ask(q, lead) { const order = rnd.shuffle(q[1].map((t, i) => i)); return await pick(q[0], order.map(i => ({ id: i, t: q[1][i] })), { noCancel: 1, lead }) === 0; },
  async apply() {
    const c = civ(); const id = await pick('เลือกสายงานที่จะสอบ', Object.entries(TRACKS).map(([k, t]) => ({ id: k, t: t.th, s: t.d })), { lead: `สมัครได้สายเดียว · ค่าสมัคร ${FEE} ฿ ไม่คืน` }); if (!id || !career.spend(FEE, 'ค่าสมัครสอบนายสิบตำรวจ')) return; c.track = career.d.track = id; audio.ui('cash'); hud.toast(`สมัคร${TRACKS[id].th}แล้ว ไปสอบที่สถานีตำรวจได้เลย`, 'good', 6); this.to('exam');
  },
  // ------------------------------------------------------------- out in town
  worldSpots(s) {
    if (!civ()) return; const at = (step, ok) => () => civ()?.step === step && (!ok || ok());
    const sh = shop(); s({ x: sh.x, z: sh.z, r: 3.6, pr: -5, label: `ถ่ายเอกสารและรูปติดบัตร · ${COPY} ฿`, when: at('docs', () => !civ().docs.copy), fn: () => { if (career.spend(COPY, 'ถ่ายเอกสารและรูปติดบัตร')) this.doc('copy', 'ได้สำเนาเอกสารพร้อมรูปติดบัตรแล้ว'); } });
    s({ x: HOSPITAL.x, z: HOSPITAL.z, r: 15, pr: -5, label: `ขอใบรับรองแพทย์ · ${CERT} ฿`, when: at('docs', () => !civ().docs.medical), fn: () => this.medical() });
    const w = this.wallet(); s({ x: w.x, z: w.z, r: 2.2, pr: -5, label: 'เก็บกระเป๋าสตางค์ที่ตกอยู่', when: at('deed', () => !civ().wallet), fn: () => this.pickUp() });
    s({ x: STATION.door.x, z: STATION.door.z, r: 4, pr: -5, label: 'ส่งกระเป๋าคืนที่ร้อยเวร', when: at('deed', () => civ().wallet), fn: () => this.giveBack() });
    const a = yard(-18, -16); s({ x: a.x, z: a.z, r: 3, pr: -4, label: 'ซ้อมวิ่ง 300 เมตร', when: () => civ() && !this.run && ['train', 'apply', 'exam'].includes(civ().step), fn: () => this.practice() });
    s({ x: STATION.door.x, z: STATION.door.z, r: 4, pr: -5, label: 'เข้าสอบตำรวจ', when: at('exam', () => G.day >= civ().day && !this.run), fn: () => this.exam() });
    this.litter();
  },
  /** the wallet lying by the road, only while it is waiting there */
  litter() { const want = civ()?.step === 'deed' && !civ().wallet; if (!want) return this.clearProps(); if (this.props.length) return; const w = this.wallet(); /* a wallet lying open-ended, a red note sticking out of it: brown alone is not seen on the pavement */ this.props.push(this.box3(w.x, w.z, .26, .05, .17, '#4a2412'), this.box3(w.x + .15, w.z + .02, .12, .012, .09, '#d0342c')); },
  box3(x, z, sx, sy, sz, color) { const T = G.THREE, m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), new T.MeshStandardNodeMaterial({ color, roughness: .6 })); m.position.set(x, groundH(x, z) + sy / 2 + .01, z); m.castShadow = true; G.scene.add(m); return m; },
  clearProps() { for (const m of this.props) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.props = []; },
  async medical() { if (!career.spend(CERT, 'ใบรับรองแพทย์')) return; await hud.fade(true, 'พยาบาลวัดความดัน ชั่งน้ำหนัก วัดสายตา หมอเซ็นใบรับรอง', 1.4); G.min += 45; await hud.fade(false); this.doc('medical', 'ได้ใบรับรองแพทย์แล้ว'); },
  async pickUp() { civ().wallet = 1; this.clearProps(); audio.hit('leather'); career.save(); await dlg.line('คุณ', 'กระเป๋าสตางค์มีบัตรประชาชนกับเงินอยู่หลายพัน เจ้าของคงกำลังตามหาแย่ เอาไปส่งตำรวจดีกว่า', false); this.obj(); },
  async giveBack() { G.busy = 1; const who = OFFICERS.wichai.name; await dlg.line(who, 'ขอบใจมาก เจ้าของเพิ่งมาแจ้งหายเมื่อครู่นี้เอง เดี๋ยวลงบันทึกประจำวันให้', true); await dlg.line(who, 'ได้ยินว่าจะสอบตำรวจเหรอ ซ้อมวิ่งไว้ด้วยนะ หลายคนตกตรงนี้ ใช้ลานจอดรถเราได้', true); G.busy = 0; civ().good = 1; career.d.life.stress = clamp(career.d.life.stress - .05, 0, 1); hud.toast('พลเมืองดี: มีบันทึกความดีติดตัวไปถึงห้องสัมภาษณ์', 'good', 6); this.to('train'); },
  async practice() { const r = await this.test('laps'); if (r == null) return; const L = career.d.life; L.fit = clamp(L.fit + .04, 0, 1); L.fatigue = clamp(L.fatigue + .05, 0, 1); hud.toast(r.ok ? `ผ่านเกณฑ์ ${r.t.toFixed(1)} วินาที` : `ช้าไป ${r.t.toFixed(1)} วินาที (เกณฑ์ ${r.limit}) ลองพักแรงแล้วซ้อมใหม่`, r.ok ? 'good' : 'warn', 6); if (civ().step === 'train' && r.ok) this.to('apply'); else this.obj(); },
  // ------------------------------------------------------------- the running tests
  /** kind: 'laps' (1,000 m in 4:55, at 300 m here) or 'shuttle' (two blocks from 10 m, one at a time, 13 s). The clock starts when the start circle is left */
  test(kind) {
    if (this.run) return Promise.resolve(null); const A = kind === 'laps' ? yard(-18, -16) : yard(-8, -16), B = kind === 'laps' ? yard(12, -16) : yard(2, -16);
    const legs = kind === 'laps' ? Array.from({ length: 10 }, (_, i) => [i % 2 ? A : B, i % 2 ? `รอบที่ ${(i + 1) / 2}/5` : 'ไปสุดลาน']) : [[B, 'หยิบท่อนไม้ท่อนแรก'], [A, 'นำมาวางในวงกลม'], [B, 'หยิบท่อนที่สอง'], [A, 'นำมาวางในวงกลม']];
    const limit = kind === 'laps' ? 88 : 13, name = kind === 'laps' ? 'วิ่ง 300 เมตร' : 'วิ่งกลับตัวเก็บของ 10 เมตร';
    const blocks = kind === 'shuttle' ? [this.box3(B.x, B.z, .06, .3, .06, '#d9a441'), this.box3(B.x + .2, B.z, .06, .3, .06, '#d9a441')] : [];
    this.box?.remove(); this.box = el('div', 'pan'); this.box.id = 'runbox'; this.box.style.cssText = 'position:absolute;left:50%;top:14%;transform:translateX(-50%);padding:.6em 1.4em;text-align:center;font-size:1.3em;z-index:5'; root.append(this.box);
    G.player.a.place(A.x, A.z, Math.atan2(B.x - A.x, B.z - A.z)); G.player.cy = G.player.a.yaw; G.player.st = 1; G.player.winded = 0; G.player.setCam(null);
    return new Promise(res => { this.run = { kind, A, legs, i: 0, t: 0, go: false, limit, name, blocks, res }; this.aim(); });
  },
  aim() { const r = this.run, [p, t] = r.legs[r.i]; hud.objective({ t: r.name, d: `${t} · จำกัด ${r.limit} วินาที`, at: { x: p.x, z: p.z, addr: t }, kind: 'call' }); },
  /** ok: within the limit; null: walked away from it */
  stop(done) { const r = this.run; if (!r) return; this.run = null; this.box?.remove(); this.box = null; for (const m of r.blocks) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } hud.objective(null); r.res(done ? { ok: r.t <= r.limit, t: r.t, limit: r.limit } : null); },
  update(dt) {
    const r = this.run; if (!r) return; const p = G.player; if (G.place !== 'world' || p.car || dist2(p.x, p.z, r.A.x, r.A.z) > 90) { hud.toast('ยกเลิกการวิ่ง', 'warn'); return this.stop(false); }
    if (!r.go && dist2(p.x, p.z, r.A.x, r.A.z) > 1) { r.go = true; audio.ui('tick'); } if (r.go) r.t += dt;
    this.box.textContent = r.go ? `${r.t.toFixed(1)} / ${r.limit} วินาที` : 'ออกจากจุดเริ่มเมื่อพร้อม เวลาจะเริ่มเดิน';
    const [q] = r.legs[r.i]; if (dist2(p.x, p.z, q.x, q.z) < 1.6) { r.i++; audio.ui('tick'); if (r.kind === 'shuttle' && r.i % 2 && r.blocks[(r.i - 1) / 2]) r.blocks[(r.i - 1) / 2].visible = false; if (r.i === r.legs.length) return this.stop(true); this.aim(); }
    if (r.t > r.limit + 20) { this.stop(true); }
  },
  // ------------------------------------------------------------- exam day
  async exam() {
    const c = civ(); if (G.busy || !c || c.step !== 'exam') return; const gen = ++this.gen, live = () => gen === this.gen, line = (who, t) => dlg.line(who, t, true); const boss = OFFICERS.mercer;
    G.busy = 1; this.sitting = true; await hud.fade(true, `<b>สนามสอบ สถานีตำรวจ${hub.r.th}</b><br><span class="dim">${TRACKS[c.track].th}</span>`, 1); if (!live()) return;
    free.end(); G.shift.phase = 'off'; if (G.player.car) G.player.exit(); G.min = Math.max(G.min % 1440, 8 * 60); hud.objective(null); await interiors.enter('station', 'seat'); if (!live()) return;
    const R = interiors.cur; R.screen.redraw(slide(['สอบคัดเลือกบุคคลภายนอก', TRACKS[c.track].th, 'ข้อเขียน 10 ข้อ · ผ่านที่ ' + PASS, 'ห้ามใช้โทรศัพท์'], 'สนามสอบนายสิบตำรวจ')); await Promise.all([interiors.person(boss.def, .78, 5.38, Math.PI / 2), ...[[{ body: 'Male_Adult_07' }, 4.12, 1.28], [{ body: 'Female_Adult_01' }, 4.12, 2.32], [{ body: 'Male_Adult_17' }, 4.12, 5.12], [{ body: 'Male_Adult_04' }, 6.12, 1.3]].map(([def, x, z]) => interiors.person(def, x, z, -Math.PI / 2, { sitH: 0 }))]); if (!live()) return;
    /* seen from the candidate's own chair */ G.player.setCam({ pos: new G.THREE.Vector3(R.ox + 7.2, 1.5, 4.6 + R.oz), look: new G.THREE.Vector3(R.ox + .6, 1.2, R.oz + 3.9), fov: 50, cut: 'exam', hideMe: true }); await hud.fade(false);
    // the written paper
    await line('กรรมการคุมสอบ', 'ข้อเขียนสิบข้อ ต้องได้อย่างน้อยหกข้อ ห้ามใช้โทรศัพท์ เริ่มทำได้'); if (!live()) return; let score = 0; const P = paper(c.track);
    for (let i = 0; i < P.length; i++) { if (await this.ask(P[i], `ข้อเขียน ข้อ ${i + 1}/${P.length}`)) score++; if (!live()) return; }
    G.min += 90; c.score = score; if (score < PASS) return this.fail(`ข้อเขียนได้ ${score}/${P.length} ไม่ถึงเกณฑ์ ${PASS}`);
    await line('กรรมการคุมสอบ', `ข้อเขียนได้ ${score} คะแนนจาก ${P.length} ผ่าน ต่อไปส่งเอกสารและพิมพ์ลายนิ้วมือตรวจประวัติ`); if (!live()) return;
    // the record
    const K = career.d.disc; if (K.pts >= 5) { c.record = 1; return this.fail('ตรวจประวัติพบคดีจราจรค้าง ต้องชำระค่าปรับให้เรียบร้อยก่อนสอบรอบหน้า'); }
    // fitness, out in the yard
    await line('กรรมการคุมสอบ', 'ประวัติเรียบร้อย ลงไปทดสอบสมรรถภาพที่ลานจอดรถ มีสองสถานี สถานีละสองครั้ง'); if (!live()) return;
    await hud.fade(true, 'ทดสอบสมรรถภาพร่างกาย', .6); G.player.setCam(null); await G.world.arrive(STATION.x, STATION.z); const s = yard(-8, -16); interiors.exit(s.x, s.z, Math.PI / 2); await hud.fade(false); if (!live()) return;
    for (const kind of ['shuttle', 'laps']) {
      let ok = false; for (let n = 1; n <= 2 && !ok; n++) { G.busy = 0; const r = await this.test(kind); if (!live()) return; G.busy = 1; if (!r) break; ok = r.ok; hud.toast(ok ? `ผ่าน ${r.t.toFixed(1)} วินาที` : `ไม่ผ่าน ${r.t.toFixed(1)} วินาที (เกณฑ์ ${r.limit})${n < 2 ? ' เหลืออีกครั้ง' : ''}`, ok ? 'good' : 'warn', 5); }
      if (!ok) return this.fail('ทดสอบสมรรถภาพไม่ผ่าน ซ้อมแล้วมาใหม่');
    }
    // the interview
    await hud.fade(true, 'สอบสัมภาษณ์', .6); await interiors.enter('station', [19.9, 4.3, Math.PI]); if (!live()) return; await interiors.person(boss.def, 20.6, 1.9, 0, { sitH: 0 }); if (!live()) return;
    const S = interiors.cur; G.player.setCam({ pos: new G.THREE.Vector3(S.ox + 21.8, 1.65, S.oz + 5.6), look: new G.THREE.Vector3(S.ox + 20.3, 1.15, S.oz + 2.2), fov: 44, cut: 'talk' }); await hud.fade(false);
    await line(boss.name, c.good ? `คุณ${career.d.name} ผมเห็นบันทึกว่าคุณเคยเก็บกระเป๋าเงินมาส่งคืน ดีมาก เริ่มสัมภาษณ์กันเลย` : `คุณ${career.d.name} นั่งตามสบาย ผมมีคำถามสามข้อ`); if (!live()) return; let good = c.good ? 1 : 0;
    for (const k of ['why', 'friend', c.track]) { const [q, A] = TALK[k]; await line(boss.name, q); if (!live()) return; const L = rnd.shuffle([...A.keys()]); if (A[await pick(q, L.map(i => ({ id: i, t: A[i][0] })), { noCancel: 1, lead: 'สัมภาษณ์' })][1]) good++; if (!live()) return; }
    if (good < 3) return this.fail('สัมภาษณ์ไม่ผ่าน กรรมการยังไม่มั่นใจในทัศนคติ');
    await line(boss.name, 'ขอบคุณ ต่อไปตรวจร่างกายและสุขภาพจิต แล้วรอประกาศผล'); if (!live()) return;
    await hud.fade(true, 'ตรวจร่างกายโดยแพทย์ตำรวจ · ทำแบบประเมินสุขภาพจิต', 1.6); if (!live()) return; return this.graduate();
  },
  /** back outside; another round tomorrow */
  async fail(why) {
    const c = civ(); c.fails++; c.day = G.day + 1; audio.ui('bad'); await hud.fade(true, `<b>ยังไม่ผ่านรอบนี้</b><br><span class="dim">${why}</span>`, 2.6); this.sitting = false; G.player.setCam(null); this.stop(false); const b = STATION.back || STATION.door;
    await G.world.arrive(b.x, b.z); if (G.place !== 'world') interiors.exit(b.x, b.z, b.yaw); else { interiors.clearCast(); G.player.place(b.x, b.z, b.yaw); } if (c.record) { c.record = 0; career.spend(1000, 'ชำระค่าปรับค้าง', true); career.d.disc.pts = 0; } G.min += 30; free.begin(); G.busy = 0; career.save(); await hud.fade(false); hud.toast(why, 'bad', 7); this.obj();
  },
  /** a year at the police school goes by, then the choice of watch and the first day */
  async graduate() {
    const c = civ(), d = career.d, T = TRACKS[c.track]; G.busy = 1; this.sitting = true; hud.objective(null); audio.ui('up');
    await hud.fade(true, `<b>สอบผ่าน</b><br><span class="dim">${T.th}</span>`, 2.2); await hud.fade(true, 'โรงเรียนนายสิบตำรวจ<br><span class="dim">ฝึกระเบียบแถว กฎหมาย การใช้อาวุธ ยุทธวิธี และการช่วยชีวิต 12 เดือน</span>', 2.6); await hud.fade(true, `สำเร็จการฝึกอบรม<br><b>สิบตำรวจตรี ${d.name}</b>`, 2.2);
    /* in front of the station in uniform for the first time. The dark screen lies over every list, so it goes before the watch is asked */
    const at = yard(0, -16), eye = yard(.15, -13), look = yard(-.9, -16); await G.world.arrive(at.x, at.z); interiors.exit(at.x, at.z, at.yaw); await G.dress(false); G.player.place(at.x, at.z, at.yaw); const y = G.player.a.y; G.player.setCam({ pos: new G.THREE.Vector3(eye.x, y + 1.5, eye.z), look: new G.THREE.Vector3(look.x, y + 1.1, look.z), fov: 44, cut: 'grad' }); await hud.fade(false);
    let w = null; while (!w) w = await pick('เลือกกะเข้าทำงาน', Object.entries(WATCH).map(([k, W]) => ({ id: k, t: `${W.th} · ${W.t}`, s: W.d })), { noCancel: 1, lead: `ประจำ${T.th} สถานีตำรวจ${hub.r.th}` });
    await hud.fade(true); G.player.setCam(null); this.sitting = false;
    this.clearProps(); d.civ = null; d.track = c.track; d.focus = T.focus; d.watch = w; d.rank = 0; d.study = 0; d.disc = { pts: 0, act: 0, log: [] }; d.life.fit = clamp(d.life.fit + .15, 0, 1); d.life.fatigue = .12; d.life.hunger = .2; d.worked = 0;
    G.day = d.day = 365; d.board = 369; /* the same day of the week as day one, a year on */ G.min = d.min = { day: 295, swing: 720, night: 1140 }[w]; G.busy = 0; G.drive = G.patrol; await home.start(true); career.save(); setTimeout(() => fto.say('home'), 2500);
  },
  abort() { this.gen++; if (this.sitting) G.busy = 0; this.sitting = false; this.stop(false); this.clearProps(); },
};
G.recruit = recruit;
on('quit', () => recruit.abort());
