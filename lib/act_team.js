/* OUR TEAM · A TRANSFER THE NEW SITE ACCEPTS (21-11-2026, step 21 – the pictures he approved: 2, 10, 11).
 * Asked: "application madhe aplela team cha ek option asel yat rcl company che sagle employee distil other site che pn distil card
 * style madhe tyanch name photo … mobile number email kuthe kam krtat … upcoming bday distil aaj asel tr aajcha pn" – his answers: name,
 * designation, number and e-mail are shown to everybody; the age yes, the year of birth no.
 * "transfer employee … kiti days jatoy ki permanent jatoy konte site war jatoy … jo prynt jya site kade zalel site warti accept hot
 * nahi to prynt sign in out everywhere asel … tikdle hr ni accept kel ki … tyach sagle details distil document te sagle … kadhi pasun
 * ala ani tyach sign in location tya site che all ki selected … approved mhanla ki ho hr la alerts … transfer je krta aahet tyana all
 * site distil".
 *   OUR TEAM (teamAll): every employee of every site who has not left – for everybody, "My HR" too. Only what he said: name, photo,
 *   designation, department, site, mobile, e-mail, the birthday's day and month with the age. Nothing else of the record.
 *   A TRANSFER (hr_transfers): who may transfer ("emp_transfer") SENDS a person of his site to ANY site – some days (to a date) or
 *   permanent, when he leaves, why. While it is "sent" (from the moment he leaves) the person may punch at a work place of ANY site –
 *   the travel day is not lost. The NEW site's HR (who may transfer there) opens it – his record and papers – and ACCEPTS: from which
 *   day, where he may punch (all places of the site / selected), whom he reports to; then he is that site's employee from that day and
 *   the HO HR is told. Or rejects with the reason: he stays where he was. "Some days": the day after the last day he is back by itself.
 *   The quick transfer of before (empTransfer – only to a site where the same person has HR) is unchanged. */
'use strict';
const { fail } = require('./http');
const { db, enc } = require('./db');
const DEMO = require('./demo');      // (22-11-2026) a demo site is kept apart from the real ones, both ways
const { audit } = require('./audit');
const R = require('./rules');
const C = require('./coming');
const store = require('./store');
const power = require('./powers');

const NOT_READY21 = require('./act_flows').NOT_READY21;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, SITE = /^[A-Z0-9]{1,12}$/;
const me = s => require('./act_attend').me(s);
const ready = e => { if (e && e.code === 'notinstalled') throw fail(400, NOT_READY21, 'notready21'); throw e; };
const soft = p => p.catch(e => { if (e && e.code === 'notinstalled') return null; throw e; });
const uid = v => { const t = String(v || ''); if (!UUID.test(t)) throw fail(400, 'This was not found.', 'notfound'); return t; };
const office = s => { if (s.role === 'self') throw fail(403, 'This is for the HR office only.', 'role'); };
const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const addDays = (d, n) => require('./day').addDays(d, n);
const dmy = d => String(d || '').slice(0, 10).split('-').reverse().join('-');
const TR = 'id,employee_id,from_site,to_site,mode,leaves_at,from_day,to_day,reason,status,sent_by,sent_at,start_day,places_mode,place_ids,reporting,decided_by,decided_at,reject_reason,back,returned_at';
const EMP = 'id,code,name,category,site,status,mobile,email,portal_email,department_id,designation_id,reports_to,joined_on,dob';
const BDAY_DAYS = 7, PAGE = 60;

async function names() {
  const [des, dep] = await Promise.all([db('GET', 'hr_designations?select=id,name&limit=2000'), db('GET', 'hr_departments?select=id,name&limit=2000')]), d = {}, p = {};
  (des || []).forEach(x => { d[x.id] = x.name; }); (dep || []).forEach(x => { p[x.id] = x.name; });
  return { des: d, dep: p };
}
async function photosOf(ids) {
  const first = {};
  for (const c of chunks(ids, 80)) ((await db('GET', 'hr_employee_docs?select=employee_id,path,created_at&kind=eq.photo&active=is.true&mime=like.image*&employee_id=in.(' + c.join(',') + ')&order=created_at.desc')) || []).forEach(d => { if (!first[d.employee_id]) first[d.employee_id] = d.path; });
  const paths = Object.keys(first).map(k => first[k]), got = paths.length ? await store.links(paths, 900) : {}, out = {};
  Object.keys(first).forEach(k => { if (got[first[k]]) out[k] = got[first[k]]; });
  return out;
}
// the age on a day, from a date of birth (never the year itself)
const ageOn = (dob, day) => { if (!dob) return null; const a = +day.slice(0, 4) - +String(dob).slice(0, 4) - (day.slice(5) < String(dob).slice(5, 10) ? 1 : 0); return a > 0 && a < 120 ? a : null; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayMonth = d => (d ? +String(d).slice(8, 10) + ' ' + MON[+String(d).slice(5, 7) - 1] : '');

/* ───── the rule of his work places while a transfer is on its way / after it was accepted (act_attend.placesOf asks) ─────
 * { any: true }   – sent and he has left: a work place of ANY site;   { only: [ids] } – accepted with "selected" places;   null – as always.
 * A "some days" transfer whose last day is over is put back here first (so the day after he is his old site's again). */
async function placeRule(emp, day) {
  const rows = await soft(db('GET', 'hr_transfers?select=' + TR + '&employee_id=eq.' + emp.id + '&status=in.(sent,accepted)&order=sent_at.desc&limit=5'));
  if (!rows || !rows.length) return null;
  const sent = rows.find(t => t.status === 'sent'); if (sent && Date.parse(sent.leaves_at) <= Date.now()) return { any: true, transfer: sent.id };
  const acc = rows.find(t => t.status === 'accepted' && !t.returned_at && t.to_site === emp.site && t.start_day <= day);
  if (acc && acc.mode === 'days' && acc.to_day && acc.to_day < day) { await goBack(acc, 'system'); return { moved: true }; }
  if (acc && acc.places_mode === 'selected' && (acc.place_ids || []).length) return { only: acc.place_ids, transfer: acc.id };
  return null;
}
// "some days" is over: he is his old site's again from the day after the last day
async function goBack(t, by) {
  const from = addDays(t.to_day, 1), b = t.back || {};
  const done = (await db('PATCH', 'hr_transfers?id=eq.' + t.id + '&status=eq.accepted&returned_at=is.null', { status: 'returned', returned_at: new Date().toISOString() }, 'return=representation')) || [];
  if (!done.length) return false;
  await db('PATCH', 'hr_employment?employee_id=eq.' + t.employee_id + '&valid_to=is.null', { valid_to: t.to_day }, 'return=minimal');
  await db('POST', 'hr_employment', [{ employee_id: t.employee_id, site: t.from_site, department_id: b.department_id || null, designation_id: b.designation_id || null, reports_to: b.reports_to || null, valid_from: from, note: 'Back from ' + t.to_site + ' (transfer for some days)', created_by: by }], 'return=minimal');
  await db('PATCH', 'hr_employees?id=eq.' + t.employee_id, { site: t.from_site, department_id: b.department_id || null, designation_id: b.designation_id || null, reports_to: b.reports_to || null, updated_by: by, updated_at: new Date().toISOString() }, 'return=minimal');
  if ((b.reports_to || null)) await require('./act_reporting').syncPrimary(t.employee_id, b.reports_to, from, by, 'Back from ' + t.to_site).catch(() => {});
  await audit(t.from_site, by, 'Employee back from a transfer', t.employee_id, { transfer: t.id, from: t.to_site, on: from });
  return true;
}
// every transfer for some days whose last day is over (the daily job calls it; a person's own punch does it for him at once)
async function returnDue() {
  const rows = (await soft(db('GET', 'hr_transfers?select=' + TR + '&status=eq.accepted&mode=eq.days&returned_at=is.null&to_day=lt.' + R.today() + '&limit=500'))) || []; let n = 0;
  for (const t of rows) if (await goBack(t, 'system')) n++;
  return { back: n };
}
async function siteCodes(s) {
  const set = {}; ((s.info && s.info.sites) || []).forEach(x => { if (x && x.code) set[x.code] = x.name || x.code; });
  for (const q of ['hr_places?select=site&removed_at=is.null&limit=5000', 'hr_employees?select=site&status=neq.left&limit=20000']) ((await db('GET', q)) || []).forEach(r => { if (r.site && !set[r.site]) set[r.site] = r.site; });
  return Object.keys(set).filter(k => DEMO.sees(s, k)).sort().map(k => ({ code: k, name: set[k] }));      // (a demo site: only itself · a real site: never a demo site)
}
async function cardsOf(ids) {
  const by = {}, n = await names(); for (const c of chunks([...new Set(ids.filter(Boolean))], 80)) ((await db('GET', 'hr_employees?select=' + EMP + '&id=in.(' + c.join(',') + ')')) || []).forEach(e => { by[e.id] = { id: e.id, code: e.code, name: e.name, category: e.category, site: e.site, designation: n.des[e.designation_id] || '', department: n.dep[e.department_id] || '' }; });
  return by;
}
const shape = (t, e) => ({ id: t.id, employee: e || { id: t.employee_id }, from_site: t.from_site, to_site: t.to_site, mode: t.mode, leaves_at: t.leaves_at, from_day: t.from_day, to_day: t.to_day, reason: t.reason, status: t.status,
  sent_by: t.sent_by, sent_at: t.sent_at, start_day: t.start_day, places_mode: t.places_mode, place_ids: t.place_ids || [], reporting: t.reporting || [], decided_by: t.decided_by, decided_at: t.decided_at, reject_reason: t.reject_reason, returned_at: t.returned_at,
  travel: t.status === 'sent' && Date.parse(t.leaves_at) <= Date.now() });
// the HO HR is told (his app's list, and e-mail / WhatsApp when the notices are switched on) – a miss never stops the transfer
async function tellHo(t, e, text) {
  try {
    const ho = ((await db('GET', 'hr_ho_hr?select=email&limit=50')) || []).map(r => String(r.email || '').toLowerCase()).filter(Boolean); if (!ho.length) return 0;
    const inq = ho.map(v => '"' + v.replace(/["\\(),]/g, '') + '"').join(','), people = (await db('GET', 'hr_employees?select=id,site,mobile,email,portal_email&status=neq.left&or=' + enc('(email.in.(' + inq + '),portal_email.in.(' + inq + '))'))) || [];
    const r = await require('./notify').add(people.map(p => ({ site: p.site, employee_id: p.id, kind: 'general', title: 'Employee transferred', body: text, mobile: p.mobile, email: p.portal_email || p.email, by: 'system' })));
    return (r && r.queued) || 0;
  } catch (err) { return 0; }
}

const ACT = {
  /* ───── OUR TEAM – everybody ───── */
  // { q, site, offset } → people (60 a page), the sites with their counts, the birthdays of today and the coming week
  async teamAll(s, x) {
    if (s.role === 'self') { const emp = await me(s); if (!emp) throw fail(403, 'Your employee record was not found.', 'role'); }
    const q = R.str(x && x.q, 40).replace(/[%_*,()\\"]/g, ' ').trim(), site = SITE.test(String((x && x.site) || '').toUpperCase()) ? String(x.site).toUpperCase() : '', off = Math.max(0, Math.floor(+(x && x.offset) || 0)), today = R.today();
    const apart = DEMO.scope(s);      // (22-11-2026) a demo site's person: his demo site only · everybody else: never a demo site's made-up people
    const all = (await db('GET', 'hr_employees?select=id,site,dob,name,designation_id&status=neq.left' + apart + '&order=name,id&limit=20000')) || [], n = await names();
    const sites = {}; all.forEach(e => { sites[e.site] = (sites[e.site] || 0) + 1; });
    const bdays = all.map(e => { const b = C.yearly(e.dob && String(e.dob).slice(0, 10), today, BDAY_DAYS); return b ? { id: e.id, name: e.name, site: e.site, designation: n.des[e.designation_id] || '', in: b.in, day: dayMonth(b.day), today: b.in === 0 } : null; }).filter(Boolean).sort((a, b) => a.in - b.in || (a.name < b.name ? -1 : 1)).slice(0, 40);
    const like = q ? '&or=' + enc('(name.ilike.*' + q + '*,code.ilike.*' + q + '*,mobile.ilike.*' + q + '*,site.ilike.*' + q + '*)') : '';
    const rows = (await db('GET', 'hr_employees?select=' + EMP + '&status=neq.left' + apart + (site && DEMO.sees(s, site) ? '&site=eq.' + enc(site) : '') + like + '&order=name,id&limit=' + (PAGE + 1) + '&offset=' + off)) || [], page = rows.slice(0, PAGE);
    const ph = await photosOf(page.map(e => e.id).concat(bdays.slice(0, 12).map(b => b.id)));
    return { today: today, total: all.length, sites: Object.keys(sites).sort().map(k => ({ code: k, count: sites[k] })), birthdays: bdays.map(b => Object.assign(b, { photo: ph[b.id] || '' })),
      people: page.map(e => ({ id: e.id, name: e.name, category: e.category, designation: n.des[e.designation_id] || '', department: n.dep[e.department_id] || '', site: e.site, mobile: e.mobile || '', email: e.portal_email || e.email || '', birthday: e.dob ? dayMonth(e.dob) : '', age: ageOn(e.dob, today), photo: ph[e.id] || '' })),
      more: rows.length > PAGE, offset: off };
  },

  /* ───── A TRANSFER ───── */
  // the sites a person can be sent to (every site), and what waits here
  async transferSetup(s) {
    office(s); const may = power.has(s, 'emp_transfer');
    const inn = (await db('GET', 'hr_transfers?select=id&to_site=eq.' + enc(s.site) + '&status=eq.sent&limit=500').catch(ready)) || [];
    return { ready: true, may: may, site: s.site, sites: (await siteCodes(s)).filter(x => x.code !== s.site), coming: inn.length };
  },
  // { id, to_site, mode: 'days' | 'permanent', to_day, leaves_at, reason }
  async transferSend(s, x) {
    await power.need(s, 'emp_transfer'); const e = ((await db('GET', 'hr_employees?select=' + EMP + '&id=eq.' + uid(x && x.id) + '&site=eq.' + enc(s.site))) || [])[0]; if (!e) throw fail(404, 'This employee was not found on this site.', 'notfound');
    if (e.status === 'left') throw fail(400, 'This employee has left.', 'left');
    const to = String(x.to_site || '').toUpperCase(); if (!SITE.test(to) || to === e.site || !(await siteCodes(s)).some(v => v.code === to)) throw fail(400, 'To site: choose another site.', 'to_site');
    const mode = x.mode === 'days' ? 'days' : x.mode === 'permanent' ? 'permanent' : ''; if (!mode) throw fail(400, 'How long: some days or permanent.', 'mode');
    const now = Date.now(), at = x.leaves_at ? Date.parse(String(x.leaves_at)) : now; if (isNaN(at) || at < now - 3 * 86400000 || at > now + 30 * 86400000) throw fail(400, 'Leaves on: a day from 3 days back to 30 days ahead.', 'leaves_at');
    const fromDay = R.today(at), toDay = mode === 'days' ? R.date(x.to_day) : null; if (mode === 'days' && (!toDay || toDay < fromDay)) throw fail(400, 'Up to: the last day at the new site (not before he leaves).', 'to_day');
    const reason = R.str(x.reason, 300); if (reason.length < 3) throw fail(400, 'Reason: write why he is transferred.', 'reason');
    let t;
    try { t = (await db('POST', 'hr_transfers', [{ employee_id: e.id, from_site: e.site, to_site: to, mode: mode, leaves_at: new Date(at).toISOString(), from_day: fromDay, to_day: toDay, reason: reason, sent_by: s.email, back: { department_id: e.department_id, designation_id: e.designation_id, reports_to: e.reports_to } }], 'return=representation'))[0]; }
    catch (err) { if (err && err.code === 'duplicate') throw fail(409, 'A transfer of this employee already waits to be accepted.', 'open'); return ready(err); }
    await audit(s.site, s.email, 'Transfer sent', e.code + ' ' + e.name, { transfer: t.id, to: to, mode: mode, leaves: fromDay, to_day: toDay, reason: reason });
    return { ready: true, transfer: shape(t, (await cardsOf([e.id]))[e.id]) };
  },
  // { dir: 'in' (coming to this site) | 'out' (sent from this site) | 'all' (the Super Admin / HO HR: every site), status }
  async transferList(s, x) {
    office(s); const dir = x && x.dir === 'out' ? 'out' : x && x.dir === 'all' && s.role === 'super' ? 'all' : 'in', st = ['sent', 'accepted', 'rejected', 'cancelled', 'returned'].indexOf(x && x.status) > -1 ? x.status : '';
    const rows = (await db('GET', 'hr_transfers?select=' + TR + (dir === 'all' ? '' : '&' + (dir === 'in' ? 'to_site' : 'from_site') + '=eq.' + enc(s.site)) + (st ? '&status=eq.' + st : '') + '&order=sent_at.desc&limit=300').catch(ready)) || [];
    const by = await cardsOf(rows.map(t => t.employee_id));
    return { ready: true, dir: dir, may: power.has(s, 'emp_transfer'), rows: rows.map(t => shape(t, by[t.employee_id])) };
  },
  // the new site's HR looks at who is coming: his record, his papers, this site's work places to choose from. { id }
  async transferOpen(s, x) {
    office(s); const t = ((await db('GET', 'hr_transfers?select=' + TR + '&id=eq.' + uid(x && x.id)).catch(ready)) || [])[0]; if (!t) throw fail(404, 'This transfer was not found.', 'notfound');
    if (s.role !== 'super' && s.site !== t.to_site && s.site !== t.from_site) throw fail(403, 'This transfer is not of your site.', 'site');
    const e = ((await db('GET', 'hr_employees?select=' + EMP + '&id=eq.' + t.employee_id)) || [])[0] || {}, n = await names(), out = shape(t, (await cardsOf([t.employee_id]))[t.employee_id]);
    const full = s.role === 'super' || power.has(s, 'emp_transfer');
    const person = { id: e.id, code: e.code, name: e.name, category: e.category, designation: n.des[e.designation_id] || '', department: n.dep[e.department_id] || '', mobile: e.mobile || '', email: e.portal_email || e.email || '', joined_on: e.joined_on, photo: (await photosOf([e.id]))[e.id] || '' };
    let papers = [];
    if (full) { const docs = (await db('GET', 'hr_employee_docs?select=id,kind,title,number,path,expires_on,created_at&employee_id=eq.' + t.employee_id + '&active=is.true&order=kind,created_at.desc&limit=100')) || [], links = docs.length ? await store.links(docs.map(d => d.path), 900) : {};
      papers = docs.filter(d => d.kind !== 'photo').map(d => ({ id: d.id, kind: d.kind, name: (R.docKind(d.kind) || {}).name || d.title || d.kind, expires_on: d.expires_on ? String(d.expires_on).slice(0, 10) : '', url: links[d.path] || '' })); }
    const places = s.site === t.to_site || s.role === 'super' ? ((await db('GET', 'hr_places?select=id,name,kind&site=eq.' + enc(t.to_site) + '&active=is.true&removed_at=is.null&order=name&limit=300')) || []) : [];
    return { ready: true, transfer: out, person: person, papers: papers, places: places, may_accept: t.status === 'sent' && (s.role === 'super' || (s.site === t.to_site && power.has(s, 'emp_transfer'))), may_cancel: t.status === 'sent' && (s.role === 'super' || (s.site === t.from_site && power.has(s, 'emp_transfer'))) };
  },
  // { id, start_day, places_mode: 'all' | 'selected', place_ids, reporting: [employee ids] } – he is this site's employee from start_day
  async transferAccept(s, x) {
    await power.need(s, 'emp_transfer'); const t = ((await db('GET', 'hr_transfers?select=' + TR + '&id=eq.' + uid(x && x.id)).catch(ready)) || [])[0]; if (!t) throw fail(404, 'This transfer was not found.', 'notfound');
    if (t.to_site !== s.site) throw fail(403, 'Only the HR of ' + t.to_site + ' accepts this transfer.', 'site'); if (t.status !== 'sent') throw fail(409, 'This transfer was already decided.', 'decided');
    const today = R.today(), start = R.date(x.start_day) || today; if (start < t.from_day || start > addDays(today, 30)) throw fail(400, 'At this site from: not before he left (' + dmy(t.from_day) + '), at most 30 days ahead.', 'start_day');
    if (t.mode === 'days' && t.to_day < start) throw fail(400, 'At this site from: it is after his last day here (' + dmy(t.to_day) + ').', 'start_day');
    const mode = x.places_mode === 'selected' ? 'selected' : 'all', want = mode === 'selected' ? [...new Set((Array.isArray(x.place_ids) ? x.place_ids : []).map(String).filter(v => UUID.test(v)))].slice(0, 60) : [];
    if (mode === 'selected') { const okIds = want.length ? ((await db('GET', 'hr_places?select=id&site=eq.' + enc(s.site) + '&active=is.true&removed_at=is.null&id=in.(' + want.join(',') + ')')) || []).map(p => p.id) : []; if (!okIds.length || okIds.length !== want.length) throw fail(400, 'Selected: choose at least one work place of this site.', 'places'); }
    const rep = [...new Set((Array.isArray(x.reporting) ? x.reporting : []).map(String).filter(v => UUID.test(v) && v !== t.employee_id))].slice(0, 5);
    if (rep.length && (((await db('GET', 'hr_employees?select=id&status=neq.left&id=in.(' + rep.join(',') + ')')) || []).length !== rep.length)) throw fail(400, 'Reporting persons: one of them was not found.', 'reporting');
    const e = ((await db('GET', 'hr_employees?select=' + EMP + '&id=eq.' + t.employee_id)) || [])[0]; if (!e || e.status === 'left') throw fail(400, 'This employee has left.', 'left');
    const open = ((await db('GET', 'hr_employment?select=valid_from&employee_id=eq.' + e.id + '&valid_to=is.null&order=valid_from.desc&limit=1')) || [])[0];
    if (open && start < open.valid_from) throw fail(400, 'At this site from: it is before his present posting began (' + dmy(open.valid_from) + ').', 'start_day');
    const now = new Date().toISOString();
    const done = (await db('PATCH', 'hr_transfers?id=eq.' + t.id + '&status=eq.sent', { status: 'accepted', start_day: start, places_mode: mode, place_ids: want, reporting: rep, decided_by: s.email, decided_at: now }, 'return=representation')) || []; if (!done.length) throw fail(409, 'This transfer was decided a moment ago.', 'decided');
    const boss = rep[0] || null, note = 'Transfer from ' + t.from_site + (t.mode === 'days' ? ' up to ' + dmy(t.to_day) : '');
    await db('PATCH', 'hr_employment?employee_id=eq.' + e.id + '&valid_to=is.null', { valid_to: start }, 'return=minimal');
    await db('POST', 'hr_employment', [{ employee_id: e.id, site: t.to_site, department_id: e.department_id, designation_id: e.designation_id, reports_to: boss, valid_from: start, note: note, created_by: s.email }], 'return=minimal');
    await db('PATCH', 'hr_employees?id=eq.' + e.id, { site: t.to_site, reports_to: boss, updated_by: s.email, updated_at: now }, 'return=minimal');
    if (boss !== (e.reports_to || null)) await require('./act_reporting').syncPrimary(e.id, boss, start, s.email, note).catch(() => {});
    await audit(t.to_site, s.email, 'Transfer accepted', e.code + ' ' + e.name, { transfer: t.id, from: t.from_site, start: start, places: mode, place_ids: want, reporting: rep });
    await audit(t.from_site, s.email, 'Employee transferred', e.code, { transfer: t.id, to: t.to_site, start: start, mode: t.mode, to_day: t.to_day });
    const told = await tellHo(t, e, e.code + ' ' + e.name + ': ' + t.from_site + ' → ' + t.to_site + (t.mode === 'days' ? ' up to ' + dmy(t.to_day) : ', permanent') + ', from ' + dmy(start) + '. Accepted by ' + s.email + '.');
    return { ready: true, transfer: shape(done[0], (await cardsOf([e.id]))[e.id]), ho_told: told };
  },
  // the new site says no (with the reason) – or the one who sent it takes it back: he stays where he was. { id, reason, cancel }
  async transferReject(s, x) {
    await power.need(s, 'emp_transfer'); const t = ((await db('GET', 'hr_transfers?select=' + TR + '&id=eq.' + uid(x && x.id)).catch(ready)) || [])[0]; if (!t) throw fail(404, 'This transfer was not found.', 'notfound');
    const cancel = !!(x && x.cancel); if (s.site !== (cancel ? t.from_site : t.to_site)) throw fail(403, cancel ? 'Only the site that sent it takes it back.' : 'Only the HR of ' + t.to_site + ' decides this transfer.', 'site');
    if (t.status !== 'sent') throw fail(409, 'This transfer was already decided.', 'decided');
    const reason = R.str(x.reason, 300); if (reason.length < 3) throw fail(400, 'Reason: write why.', 'reason');
    const done = (await db('PATCH', 'hr_transfers?id=eq.' + t.id + '&status=eq.sent', { status: cancel ? 'cancelled' : 'rejected', decided_by: s.email, decided_at: new Date().toISOString(), reject_reason: reason }, 'return=representation')) || []; if (!done.length) throw fail(409, 'This transfer was decided a moment ago.', 'decided');
    await audit(s.site, s.email, cancel ? 'Transfer taken back' : 'Transfer rejected', t.employee_id, { transfer: t.id, from: t.from_site, to: t.to_site, reason: reason });
    return { ready: true, transfer: shape(done[0], (await cardsOf([t.employee_id]))[t.employee_id]) };
  },
};
// "My HR": only Our team
const SELF = ['teamAll'];
module.exports = { ACT, SELF, placeRule, returnDue, goBack, ageOn, dayMonth };
