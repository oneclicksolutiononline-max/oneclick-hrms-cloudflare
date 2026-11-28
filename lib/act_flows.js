/* WHO VERIFIES AND WHO APPROVES – PERSON BY PERSON, STEP BY STEP (21-11-2026, step 21) · A PUNCH FROM OUTSIDE A WORK PLACE.
 * Asked: "verification and approval te pn multiple asu shaktat he role wise nahi user wise apan set krta yaw … jyana approved kraych
 * aste tyana ek asel approval home page war tyat tyana kay waiting aahe kay reject kel ani kay approved aahe"; his answer on many
 * people: "koni ekane nahi step by step asel".
 * "employee out side location madhun sign out kru shakel but tyala genuine reason deyla lagel bolun pn text yetil auto voice pn save
 * hoil … proof … photo camera madhunch … photo war location time … tyan sign out kel ki tyala tya day ch pending disel … konakade
 * verification ani kona kade approval ek or multiple … yane kuthun signout kel … near by sign out location yache pasun kiti lamb
 * hoti"; his answers: IN and OUT both; "punch approved nahi zala tr to absent hoil tyala prt regularization karayla lagel".
 *
 *   hr_approvers – for a person (or the site: a new employee and everybody with no row of his own): the users who VERIFY, then the
 *                  users who APPROVE, each in his order. Set by who may set the reporting manager ("emp_reporting") – per person, never
 *                  per role. A row is ended, never deleted.
 *   hr_flows     – one thing on its way through those steps. It keeps the people of its steps as they were when it was sent; ONE step
 *                  at a time: the first verifier, the next … the first approver, the next. A reject at any step ends it (with the reason).
 *                  Nobody decides his own (he is left out of his own steps); the Super Admin / HO HR may decide any step.
 *                  Nobody set at all: the site's HR office decides in one step (who may "Decide doubtful punches").
 *   A punch from outside: the punch itself is kept as every punch (hr_punches – never changed), marked "outside" and waiting; it
 *   counts only when the LAST step approved it (hr_punch_reviews "accepted", as for a doubtful punch); rejected = it does not count –
 *   the day is as without it, and he asks to set the day right (regularization). Reason: his words (spoken → text in the app, or
 *   typed), his voice when he spoke, and at least one photo taken by the camera – kept in the private bucket "hr-proofs". */
'use strict';
const crypto = require('crypto');
const { fail } = require('./http');
const { db, enc } = require('./db');
const { audit } = require('./audit');
const R = require('./rules');
const G = require('./geo');
const store = require('./store');
const power = require('./powers');

const PROOFS = 'hr-proofs', MAX_STAGE = 5, MAX_PHOTOS = 4, REASON_MIN = 10;
const NOT_READY21 = 'This is not set up yet: the Super Admin runs sql/hr_step21_flows.sql once in the rcl-hr Supabase → SQL Editor.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const low = v => String(v || '').trim().toLowerCase();
const ready = e => { if (e && e.code === 'notinstalled') throw fail(400, NOT_READY21, 'notready21'); throw e; };
const uid = v => { const t = String(v || ''); if (!UUID.test(t)) throw fail(400, 'This was not found.', 'notfound'); return t; };
const office = s => { if (s.role === 'self') throw fail(403, 'This is for the HR office only.', 'role'); };
const mailOf = e => low(e.portal_email || e.email);
const me = s => require('./act_attend').me(s);      // the employee his sign-in is ("My HR")
// the e-mails this sign-in is known by: his user ID – and, for "My HR", the e-mails of his employee record
const mailsOf = s => s.mails || [low(s.email)];
const own = (s, emp) => [...new Set([low(s.email), low(emp.email), low(emp.portal_email)].filter(Boolean))];
const KIND = { outside_punch: 'Punch from outside', new_employee: 'New employee' };
const HR_STEP = { outside_punch: 'review', new_employee: 'join_approve' };
// what happens when the LAST step approved a thing of a kind (api/hr.js sets it): HOOKS.new_employee = async (flow, session) => result
const HOOKS = {};
const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

/* ───── the steps of a person ───── */
const order = rows => ['verify', 'approve'].reduce((o, st) => o.concat(rows.filter(r => r.stage === st).sort((a, b) => a.pos - b.pos || a.id - b.id)), []);
const shape = (rows, ids) => ({ verify: order(rows).filter(r => r.stage === 'verify').map(r => ({ id: (ids || {})[r.email] || '', name: r.name })), approve: order(rows).filter(r => r.stage === 'approve').map(r => ({ id: (ids || {})[r.email] || '', name: r.name })) });
async function rowsFor(site, empId) {
  const q = empId ? 'or=' + enc('(employee_id.eq.' + empId + ',and(site.eq.' + site + ',employee_id.is.null))') : 'site=eq.' + enc(site) + '&employee_id=is.null';
  const rows = (await db('GET', 'hr_approvers?select=id,site,employee_id,stage,pos,email,name&ended_at=is.null&' + q + '&limit=200').catch(ready)) || [];
  return { own: rows.filter(r => r.employee_id), site: rows.filter(r => !r.employee_id) };
}
/* the people of a thing's steps, in order: [{ stage, email, name }] – his own, else the site's; himself left out; nobody: the HR office */
async function chainFor(site, emp, kind) {
  const r = await rowsFor(site, emp ? emp.id : null), me = emp ? [low(emp.email), low(emp.portal_email)].filter(Boolean) : [];
  const list = order(r.own.length ? r.own : r.site).filter(x => me.indexOf(x.email) < 0).map(x => ({ stage: x.stage, email: x.email, name: x.name }));
  return list.length ? list : [{ stage: 'approve', role: 'hr', name: 'HR office', power: HR_STEP[kind] || 'review' }];
}
const stepText = c => (c.stage === 'verify' ? 'Verify' : 'Approve') + ': ' + (c.name || c.email || 'HR office');
// may this sign-in decide the step the thing waits for?
function mayStep(s, f) {
  const c = (f.chain || [])[f.step]; if (!c || f.status !== 'pending') return false;
  if (s.role === 'super') return true;
  if (c.role === 'hr') return s.role !== 'self' && s.site === f.site && power.has(s, c.power || 'review');
  return !!c.email && mailsOf(s).indexOf(c.email) > -1;
}
const inChain = (s, f) => (f.chain || []).some(c => c.email && mailsOf(s).indexOf(c.email) > -1) || (f.steps || []).some(t => mailsOf(s).indexOf(low(t.by)) > -1);

/* ───── a punch from outside: what he must give (act_attend's punch calls these) ───── */
// { reason, voice, photos: [{ path, at, lat, lng }] } → the same, checked; the files must be his and be there
async function outsideCheck(emp, o) {
  const x = o && typeof o === 'object' ? o : {}, reason = R.str(x.reason, 600);
  if (reason.length < REASON_MIN) throw fail(400, 'Say or write the reason – why you mark attendance from outside your work place.', 'reason');
  const mine = p => typeof p === 'string' && p.indexOf(emp.id + '/') === 0 && /^[0-9a-f-]{36}\/[0-9a-z./_-]{8,120}$/.test(p) && p.indexOf('..') < 0;
  const photos = (Array.isArray(x.photos) ? x.photos : []).slice(0, MAX_PHOTOS).map(p => ({ path: String((p && p.path) || ''), at: isNaN(Date.parse(String((p && p.at) || ''))) ? null : new Date(Date.parse(p.at)).toISOString(), lat: G.num(p && p.lat), lng: G.num(p && p.lng) }));
  if (!photos.length) throw fail(400, 'Take at least one photo as proof – with the camera, now.', 'photo');
  if (photos.some(p => !mine(p.path) || !/\.jpg$/.test(p.path))) throw fail(400, 'The proof photo did not arrive – take it again.', 'photo');
  const voice = x.voice ? String(x.voice) : ''; if (voice && !mine(voice)) throw fail(400, 'The voice of the reason did not arrive – say it again.', 'voice');
  const there = await store.links(photos.map(p => p.path).concat(voice ? [voice] : []), 60, PROOFS).catch(ready);
  if (photos.some(p => !there[p.path])) throw fail(400, 'The proof photo did not arrive – take it again.', 'photo');
  if (voice && !there[voice]) throw fail(400, 'The voice of the reason did not arrive – say it again.', 'voice');
  return { reason: reason, voice: voice, photos: photos.map(p => Object.assign({ path: p.path, at: p.at }, G.okLat(p.lat) && G.okLng(p.lng) ? { lat: p.lat, lng: p.lng } : {})) };
}
// the punch was kept: it starts on its steps. near: { place, distance } of the nearest of his places
async function outsideOpen(emp, punch, body, near, chain, s) {
  const row = { site: emp.site, kind: 'outside_punch', employee_id: emp.id, punch_id: punch.id, day: punch.day, status: 'pending', chain: chain, step: 0, asked_by: s.email, sent_at: new Date().toISOString(),
    body: Object.assign({}, body, { punch: punch.kind, at: punch.at, lat: punch.lat, lng: punch.lng, place: near && near.place ? { id: near.place.id, name: near.place.name } : null, distance_m: near ? near.distance || 0 : 0 }) };
  let f;
  try { f = (await db('POST', 'hr_flows', [row], 'return=representation'))[0]; }
  catch (e) { if (e && e.code === 'duplicate') f = ((await db('GET', 'hr_flows?select=*&punch_id=eq.' + punch.id)) || [])[0]; else throw e; }
  await audit(emp.site, s.email, 'Punch from outside sent', emp.code + ' ' + punch.kind + ' ' + punch.day, { flow: f && f.id, distance_m: row.body.distance_m, waits: stepText(chain[0]) });
  return f;
}

/* ───── reading ───── */
const FLOW = 'id,site,kind,employee_id,punch_id,day,body,status,chain,step,steps,asked_by,asked_at,sent_at,decided_at';
async function people(ids) {
  const by = {}; for (const c of chunks([...new Set(ids.filter(Boolean))], 80)) ((await db('GET', 'hr_employees?select=id,code,name,site,category,designation_id&id=in.(' + c.join(',') + ')')) || []).forEach(e => { by[e.id] = e; });
  return by;
}
const km = m => (m >= 1000 ? (Math.round(m / 100) / 10) + ' km' : Math.round(m) + ' m');
function card(s, f, e) {
  const b = f.body || {}, cur = (f.chain || [])[f.step], last = (f.steps || [])[(f.steps || []).length - 1];
  return { id: f.id, kind: f.kind, what: KIND[f.kind] || f.kind, site: f.site, day: f.day, status: f.status, asked_at: f.sent_at || f.asked_at, asked_by: f.asked_by, decided_at: f.decided_at,
    employee_id: f.employee_id, code: (e && e.code) || '', name: (e && e.name) || (b.form && b.form.name) || '', category: (e && e.category) || '',
    punch: b.punch || '', at: b.at || '', reason: b.reason || '', place: b.place ? b.place.name : '', distance_m: b.distance_m || 0, distance: b.distance_m ? km(b.distance_m) : '',
    photos: (b.photos || []).length, voice: !!b.voice,
    step: f.step, of: (f.chain || []).length, waits: f.status === 'pending' && cur ? stepText(cur) : '', stage: cur ? cur.stage : '',
    chain: (f.chain || []).map((c, i) => ({ stage: c.stage, name: c.name || c.email || 'HR office', done: i < f.step || f.status === 'approved', here: f.status === 'pending' && i === f.step })),
    steps: (f.steps || []).map(t => ({ stage: t.stage, ok: t.ok, by: t.by, name: t.name || t.by, at: t.at, note: t.note || '' })),
    note: f.status === 'rejected' && last ? last.note || '' : '', can: mayStep(s, f) };
}

const ACT = {
  /* ───── who verifies / approves (the HR office sets it) ───── */
  // { id } – a person; no id: the site's own steps
  async apprGet(s, x) {
    office(s); const empId = x && x.id ? uid(x.id) : null; let emp = null;
    if (empId) { emp = ((await db('GET', 'hr_employees?select=id,code,name,site,email,portal_email&id=eq.' + empId)) || [])[0]; if (!emp) throw fail(404, 'This employee was not found.', 'notfound'); }
    const r = await rowsFor(emp ? emp.site : s.site, empId);
    const mails = [...new Set(r.own.concat(r.site).map(v => v.email))], ids = {};
    for (const c of chunks(mails, 40)) { const inq = c.map(v => '"' + v.replace(/["\\(),]/g, '') + '"').join(','); ((await db('GET', 'hr_employees?select=id,email,portal_email&status=neq.left&or=' + enc('(email.in.(' + inq + '),portal_email.in.(' + inq + '))'))) || []).forEach(e => { [low(e.portal_email), low(e.email)].filter(Boolean).forEach(v => { if (!ids[v]) ids[v] = e.id; }); }); }
    return { ready: true, employee: emp ? { id: emp.id, code: emp.code, name: emp.name, site: emp.site } : null, own: shape(r.own, ids), site: shape(r.site, ids), uses: r.own.length ? 'own' : r.site.length ? 'site' : 'hr', max: MAX_STAGE, may: power.has(s, 'emp_reporting') };
  },
  // people who can be put on a step: every site's, who have an e-mail (their user ID). { q }
  async apprPick(s, x) {
    office(s); const q = R.str(x && x.q, 40).replace(/[%_*,()\\"]/g, ' ').trim();
    const rows = (await db('GET', 'hr_employees?select=id,code,name,site,email,portal_email&status=neq.left' + require('./demo').scope(s) + (q ? '&or=' + enc('(name.ilike.*' + q + '*,code.ilike.*' + q + '*,site.ilike.*' + q + '*)') : '') + '&order=name&limit=60')) || [];
    // here: the people of THIS site whose steps are set (an e-mail is not needed for that) · otherwise: who can decide (has an e-mail)
    if (x && x.any) return { people: rows.map(e => ({ id: e.id, code: e.code, name: e.name, site: e.site })) };      // anybody (a reporting person)
    if (x && x.here) return { people: rows.filter(e => e.site === s.site).map(e => ({ id: e.id, code: e.code, name: e.name, site: e.site })) };
    return { people: rows.filter(e => mailOf(e)).map(e => ({ id: e.id, code: e.code, name: e.name, site: e.site })) };
  },
  // { id (a person; none = the site's), verify: [employee ids in order], approve: [employee ids in order] }
  async apprSet(s, x) {
    await power.need(s, 'emp_reporting'); const empId = x && x.id ? uid(x.id) : null; let emp = null;
    if (empId) { emp = ((await db('GET', 'hr_employees?select=id,code,name,site,email,portal_email&id=eq.' + empId + '&site=eq.' + enc(s.site))) || [])[0]; if (!emp) throw fail(404, 'This employee was not found on this site.', 'notfound'); }
    const ids = st => [...new Set((Array.isArray(x[st]) ? x[st] : []).map(v => String(v)))].filter(v => UUID.test(v));
    const want = { verify: ids('verify'), approve: ids('approve') }, all = [...new Set(want.verify.concat(want.approve))];
    if (want.verify.length > MAX_STAGE || want.approve.length > MAX_STAGE) throw fail(400, 'At most ' + MAX_STAGE + ' people on a step.', 'many');
    if (want.verify.some(v => want.approve.indexOf(v) > -1)) throw fail(400, 'The same person cannot verify and approve – choose him once.', 'twice');
    if (empId && all.indexOf(empId) > -1) throw fail(400, 'A person does not verify or approve his own – choose somebody else.', 'self');
    const by = {}; for (const c of chunks(all, 80)) ((await db('GET', 'hr_employees?select=id,name,email,portal_email,status&id=in.(' + c.join(',') + ')')) || []).forEach(e => { by[e.id] = e; });
    const bad = all.find(v => !by[v] || by[v].status === 'left' || !mailOf(by[v])); if (bad) throw fail(400, (by[bad] ? by[bad].name : 'A person') + ' cannot be chosen: no e-mail (sign-in) or has left.', 'person');
    const site = emp ? emp.site : s.site, now = new Date().toISOString();
    await db('PATCH', 'hr_approvers?ended_at=is.null&' + (empId ? 'employee_id=eq.' + empId : 'site=eq.' + enc(site) + '&employee_id=is.null'), { ended_at: now, ended_by: s.email }, 'return=minimal').catch(ready);
    const rows = []; ['verify', 'approve'].forEach(st => want[st].forEach((v, i) => rows.push({ site: site, employee_id: empId, stage: st, pos: i + 1, email: mailOf(by[v]), name: by[v].name, set_by: s.email })));
    if (rows.length) await db('POST', 'hr_approvers', rows, 'return=minimal');
    await audit(site, s.email, 'Who verifies / approves set', emp ? emp.code + ' ' + emp.name : 'The site\'s own steps', { verify: want.verify.map(v => by[v].name), approve: want.approve.map(v => by[v].name) });
    return ACT.apprGet(s, { id: empId });
  },

  /* ───── the proof of a punch from outside (the employee's phone) ───── */
  // the place for ONE new file of his: { kind: 'photo' | 'voice', ext } → { path, url }
  async proofUrl(s, x) {
    const emp = await me(s), voice = x && x.kind === 'voice', ext = voice ? (['m4a', 'aac', 'mp3', 'webm', 'ogg'].indexOf(String(x.ext)) > -1 ? String(x.ext) : 'm4a') : 'jpg';
    const path = emp.id + '/' + R.today() + '/' + (voice ? 'v' : 'p') + crypto.randomBytes(9).toString('hex') + '.' + ext;
    return { path: path, url: await store.uploadUrl(path, PROOFS).catch(ready) };
  },

  /* ───── Approvals: what waits for me, what I approved, what I rejected ───── */
  // { tab: 'waiting' | 'approved' | 'rejected', all } – all: the HR office sees everything of its site (who may decide doubtful punches)
  async flowList(s, x) {
    if (s.role === 'self') { const emp = await me(s); s.mails = own(s, emp); }
    const tab = ['waiting', 'approved', 'rejected'].indexOf(x && x.tab) > -1 ? x.tab : 'waiting';
    const all = !!(x && x.all) && s.role !== 'self' && (s.role === 'super' || power.has(s, 'review'));
    const st = tab === 'waiting' ? 'pending' : tab;
    let rows;
    if (all) rows = (await db('GET', 'hr_flows?select=' + FLOW + '&site=eq.' + enc(s.site) + '&status=eq.' + st + '&order=asked_at.desc&limit=300').catch(ready)) || [];
    else {
      rows = [];
      for (const m of mailsOf(s)) {
        const mine = tab === 'waiting' ? 'chain=cs.' + enc(JSON.stringify([{ email: m }])) : 'steps=cs.' + enc(JSON.stringify([{ by: m, ok: tab === 'approved' }]));
        ((await db('GET', 'hr_flows?select=' + FLOW + '&' + (tab === 'waiting' ? 'status=eq.pending&' : '') + mine + '&order=asked_at.desc&limit=300').catch(ready)) || []).forEach(f => { if (!rows.some(r => r.id === f.id)) rows.push(f); });
      }
      if (tab === 'waiting') rows = rows.filter(f => mayStep(s, f));
      // the HR office's own step (nobody set): the things of its site that wait for it
      if (tab === 'waiting' && s.role !== 'self') ((await db('GET', 'hr_flows?select=' + FLOW + '&site=eq.' + enc(s.site) + '&status=eq.pending&chain=cs.' + enc(JSON.stringify([{ role: 'hr' }])) + '&order=asked_at.desc&limit=300')) || []).forEach(f => { if (mayStep(s, f) && !rows.some(r => r.id === f.id)) rows.push(f); });
    }
    rows = rows.filter(f => f.status !== 'draft');
    const by = await people(rows.map(f => f.employee_id));
    rows.sort((a, b) => String(b.asked_at).localeCompare(String(a.asked_at)));
    return { ready: true, tab: tab, all: all, may_all: s.role !== 'self' && (s.role === 'super' || power.has(s, 'review')), rows: rows.map(f => card(s, f, by[f.employee_id])) };
  },
  // how many wait for me (the Home card, the menu's number)
  async flowCount(s) {
    if (s.role === 'self') { const emp = await me(s); s.mails = own(s, emp); }
    let rows;
    try { rows = (await db('GET', 'hr_flows?select=id,site,kind,chain,step,status&status=eq.pending&limit=1000')) || []; } catch (e) { if (e && e.code === 'notinstalled') return { ready: false, waiting: 0, kinds: {} }; throw e; }
    const mine = rows.filter(f => mayStep(Object.assign({}, s, { role: s.role === 'super' ? 'office' : s.role }), f) || (s.role === 'super' && mailsOf(s).indexOf(((f.chain || [])[f.step] || {}).email) > -1)), kinds = {}; mine.forEach(f => { kinds[f.kind] = (kinds[f.kind] || 0) + 1; });
    return { ready: true, waiting: mine.length, kinds: kinds };
  },
  // one thing with its proof: { id }
  async flowOpen(s, x) {
    if (s.role === 'self') { const emp = await me(s); s.mails = own(s, emp); }
    const f = ((await db('GET', 'hr_flows?select=' + FLOW + '&id=eq.' + uid(x && x.id)).catch(ready)) || [])[0]; if (!f) throw fail(404, 'This was not found.', 'notfound');
    const officeOfSite = s.role !== 'self' && s.site === f.site && (s.role === 'super' || power.has(s, 'review'));
    if (!(mayStep(s, f) || inChain(s, f) || mailsOf(s).indexOf(low(f.asked_by)) > -1 || officeOfSite || s.role === 'super')) throw fail(403, 'This is not yours to see.', 'role');
    const by = await people([f.employee_id]), out = card(s, f, by[f.employee_id]), b = f.body || {};
    if (f.kind === 'outside_punch') {
      const paths = (b.photos || []).map(p => p.path).concat(b.voice ? [b.voice] : []), links = paths.length ? await store.links(paths, 600, PROOFS) : {};
      out.photo_list = (b.photos || []).map(p => ({ url: links[p.path] || '', at: p.at, lat: p.lat, lng: p.lng }));
      out.voice_url = b.voice ? links[b.voice] || '' : '';
      out.lat = b.lat; out.lng = b.lng;
      // his work places of that day, the nearest first – with how far each was
      const emp = ((await db('GET', 'hr_employees?select=id,code,name,site,category,status,joined_on&id=eq.' + f.employee_id)) || [])[0];
      const places = emp ? await require('./act_attend').placesOf(emp, f.day).catch(() => []) : [];
      out.near = places.map(p => { const c = G.check(p, b.lat, b.lng); return { name: p.name, distance_m: c.distance, distance: km(c.distance), shape: p.shape, lat: p.lat, lng: p.lng, radius_m: p.radius_m }; }).sort((a, c) => a.distance_m - c.distance_m).slice(0, 3);
      if (f.punch_id) { const p = ((await db('GET', 'hr_punches?select=selfie_path,accuracy_m&id=eq.' + f.punch_id)) || [])[0]; if (p) { out.selfie_url = (await store.link(p.selfie_path, 600, store.SELFIES)) || ''; out.accuracy_m = p.accuracy_m; } }
    }
    return { ready: true, flow: out };
  },
  // verify / approve / reject the step it waits for: { id, ok, note }
  async flowDecide(s, x) {
    if (s.role === 'self') { const emp = await me(s); s.mails = own(s, emp); }
    const f = ((await db('GET', 'hr_flows?select=' + FLOW + '&id=eq.' + uid(x && x.id)).catch(ready)) || [])[0]; if (!f) throw fail(404, 'This was not found.', 'notfound');
    if (f.status !== 'pending') throw fail(409, 'This was already decided.', 'decided');
    if (!mayStep(s, f)) throw fail(403, 'This does not wait for you now – it waits for: ' + stepText(f.chain[f.step]) + '.', 'step');
    const ok = x.ok === true, note = R.str(x.note, 300); if (!ok && note.length < 3) throw fail(400, 'Why it is rejected: write the reason.', 'note');
    const emp = f.employee_id ? ((await db('GET', 'hr_employees?select=id,code,name,email,portal_email&id=eq.' + f.employee_id)) || [])[0] : null;
    if (emp && s.role !== 'super' && [low(emp.email), low(emp.portal_email)].filter(Boolean).some(m => mailsOf(s).indexOf(m) > -1)) throw fail(403, 'Nobody decides his own.', 'self');
    if (f.kind === 'outside_punch' && f.day) await require('./act_month').needOpen(f.site, f.day);      // a month the HO HR approved is closed
    const cur = f.chain[f.step], at = new Date().toISOString(), last = f.step >= f.chain.length - 1;
    // (Phase 1 – nobody decides his own) the one who added a new employee does not give the LAST approval himself (the Super Admin excepted)
    if (f.kind === 'new_employee' && ok && last && s.role !== 'super' && mailsOf(s).indexOf(low(f.asked_by)) > -1) throw fail(403, 'The one who added him cannot give the last approval himself.', 'self');
    const step = { stage: cur.stage, ok: ok, by: low(s.email), name: (s.info && s.info.name) || s.email, at: at, note: note, as: cur.email && mailsOf(s).indexOf(cur.email) > -1 ? 'step' : cur.role === 'hr' ? 'hr' : 'super' };
    const patch = { steps: (f.steps || []).concat([step]), updated_at: at };
    if (!ok) Object.assign(patch, { status: 'rejected', decided_at: at }); else if (last) Object.assign(patch, { status: 'approved', decided_at: at }); else patch.step = f.step + 1;
    let done = (await db('PATCH', 'hr_flows?id=eq.' + f.id + '&status=eq.pending&step=eq.' + f.step, patch, 'return=representation')) || [];
    if (!done.length) throw fail(409, 'This was decided a moment ago – open it again.', 'decided');
    // the last step approved a thing that makes something (a new employee): made now – if it cannot be made, the approval is taken back
    let made = null;
    if (ok && last && HOOKS[f.kind]) {
      try { made = await HOOKS[f.kind](f, s); }
      catch (e) { await db('PATCH', 'hr_flows?id=eq.' + f.id + '&status=eq.approved', { status: 'pending', decided_at: null, steps: f.steps || [], updated_at: new Date().toISOString() }, 'return=minimal'); throw e; }
      done = (await db('PATCH', 'hr_flows?id=eq.' + f.id, { employee_id: made.employee_id, body: Object.assign({}, f.body, { result: made }) }, 'return=representation')) || done;
    }
    // the end of a punch from outside: it counts (the last step approved) or it does not (a reject) – the punch itself stays as it came
    if (f.kind === 'outside_punch' && f.punch_id && (!ok || last)) {
      if (!((await db('GET', 'hr_punch_reviews?select=id&punch_id=eq.' + f.punch_id)) || []).length)
        await db('POST', 'hr_punch_reviews', [{ punch_id: f.punch_id, decision: ok ? 'accepted' : 'refused', note: ok ? 'Punch from outside approved' : note, by: s.email }], 'return=minimal');
    }
    await audit(f.site, s.email, (KIND[f.kind] || f.kind) + (ok ? (last ? ' approved' : cur.stage === 'verify' ? ' verified' : ' approved (a step)') : ' rejected'), (emp ? emp.code + ' ' : '') + (f.day || ''), { flow: f.id, step: f.step + 1, of: f.chain.length, note: note });
    return Object.assign({ ready: true, flow: card(s, done[0], emp) }, made ? { made: made } : {});
  },

  /* ───── the employee: his own punches from outside and where each stands ───── */
  async myFlows(s) {
    const emp = await me(s);
    let rows; try { rows = (await db('GET', 'hr_flows?select=' + FLOW + '&employee_id=eq.' + emp.id + '&kind=eq.outside_punch&order=asked_at.desc&limit=60')) || []; } catch (e) { if (e && e.code === 'notinstalled') return { ready: false, rows: [] }; throw e; }
    return { ready: true, rows: rows.map(f => card(s, f, emp)) };
  },
};
// what a person who has only "My HR" may call: his proof, his own, and the steps that wait for HIM (he may be somebody's verifier)
const SELF = ['proofUrl', 'myFlows', 'flowList', 'flowCount', 'flowOpen', 'flowDecide'];
module.exports = { ACT, SELF, NOT_READY21, PROOFS, HOOKS, chainFor, mayStep, outsideCheck, outsideOpen, stepText, order };
