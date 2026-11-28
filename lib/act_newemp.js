/* A NEW EMPLOYEE SENT FOR VERIFICATION (21-11-2026, step 21 – the pictures he approved: 4 to 8).
 * Asked: "add employee he pn asel jyana access ahe te add kru shaktil … adhi same document gheil ai read krel ani form auto bharel step
 * wise asel te draft save krta yeil … hr je astil te check krt ani edit krt pudhe jatil last la email and whatsapp number takun sent to
 * verification … jya site madhe to add hotey work location konte deyche te hi vicharle jail … verification la jo set ahe tyach kade
 * jail tyan approve kel ki lagech employee code ani tyach details login ch show hotil user la mail pn jail … [with his sign-in] …
 * hr je astil tyana disat rahil ki tyana konala add kelel aahe te approved zal ki nahi".
 *   A DRAFT (hr_flows, kind "new_employee", status "draft") is the adder's own: his papers first (kept under the draft's own folder in
 *   the private bucket; AI reads a photo and SUGGESTS – he checks), the details, the work (site = his site, where he may punch, whom he
 *   reports to), then the e-mail and the WhatsApp number. Saved as often as he likes.
 *   SENT: it goes through the SITE's own steps of "Who verifies / approves" (lib/act_flows.js – step by step; none set: the HR office,
 *   who may "Approve a new joiner"). Rejected (with the reason): he puts it right and sends it again.
 *   THE LAST STEP APPROVED: the employee is made with his code (as "Add employee" makes him – the same checks), his papers are attached,
 *   his work places and reporting persons set. His sign-in is the PORTAL's (its api/hrlogin – only the HR Admin of the site or the Super
 *   Admin may ask it): the PAGE of who approved asks the Portal at once when he may – with "mail": the Portal itself sends the new user
 *   the letter with his sign-in. HR's server only keeps what the Portal answered (made / has it already / refused, letter sent or not) –
 *   never a secret word of anybody. Otherwise the HR Admin gives it afterwards ("New employees" → Give sign-in, or the employee's page). */
'use strict';
const crypto = require('crypto');
const { fail } = require('./http');
const { db, enc } = require('./db');
const { audit } = require('./audit');
const R = require('./rules');
const store = require('./store');
const power = require('./powers');
const FL = require('./act_flows');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ready = e => { if (e && e.code === 'notinstalled') throw fail(400, FL.NOT_READY21, 'notready21'); throw e; };
const uid = v => { const t = String(v || ''); if (!UUID.test(t)) throw fail(400, 'This was not found.', 'notfound'); return t; };
const office = s => { if (s.role === 'self') throw fail(403, 'This is for the HR office only.', 'role'); };
const low = v => String(v || '').trim().toLowerCase();
const FLOW = 'id,site,kind,employee_id,body,status,chain,step,steps,asked_by,asked_at,sent_at,decided_at,updated_at';
const FIELDS = ['name', 'category', 'gender', 'dob', 'mobile', 'email', 'joined_on', 'department_id', 'designation_id', 'code'];
const MAX_DOCS = 12;
// what the page sent → what a draft keeps (nothing is checked hard yet – a draft may be half filled)
function clean(x) {
  const f = (x && x.form) || {}, w = (x && x.work) || {}, form = {};
  FIELDS.forEach(k => { form[k] = R.str(f[k], k === 'name' ? 80 : 60); });
  form.whatsapp = R.str(f.whatsapp, 14).replace(/\D/g, '').slice(-10); form.address = R.str(f.address, 300);
  /* (21-11-2026, asked: "employee chi monthly salary kay asel te pn de n ethe option") his month's salary as the adder proposes it:
   * a number above 0 or nothing. It is only a proposal – when the employee is made it waits for the HO HR / Super Admin as every
   * salary does (hr_salaries, approved by another person). Shown only to the adder and to who may see a salary. */
  const pay = require('./act_pay').amountOf(f.salary); form.salary = pay === null ? '' : String(pay);
  const ids = v => [...new Set((Array.isArray(v) ? v : []).map(String).filter(t => UUID.test(t)))];
  return { form: form, work: { places_mode: w.places_mode === 'selected' ? 'selected' : 'all', place_ids: ids(w.place_ids).slice(0, 60), reporting: ids(w.reporting).slice(0, 5) } };
}
function docsOf(flowId, list) {
  const re = new RegExp('^' + flowId + '/[0-9a-f]{24}\\.(jpg|png|webp|pdf)$'), seen = {}, out = [];
  (Array.isArray(list) ? list : []).slice(0, MAX_DOCS).forEach(d => {
    const path = String((d && d.path) || ''), k = R.docKind(d && d.kind); if (!re.test(path) || !k || seen[path]) return; seen[path] = 1;
    const exp = R.date(d.expires_on), iss = R.date(d.issued_on), bytes = Number(d.bytes);
    out.push({ kind: k.key || d.kind, path: path, number: R.str(d.number, 40).toUpperCase(), issued_on: iss || '', expires_on: exp || '', bytes: bytes > 0 ? bytes : 1, title: R.str(d.title, 80) });
  });
  return out;
}
const mimeOf = path => Object.keys(R.DOC_TYPES).filter(t => R.DOC_TYPES[t] === path.split('.').pop())[0] || 'application/octet-stream';
async function one(s, idv, mineOnly) {
  const f = ((await db('GET', 'hr_flows?select=' + FLOW + '&kind=eq.new_employee&id=eq.' + uid(idv)).catch(ready)) || [])[0]; if (!f) throw fail(404, 'This was not found.', 'notfound');
  if (mineOnly && low(f.asked_by) !== low(s.email) && s.role !== 'super') throw fail(403, 'Only the person who added him changes this.', 'role');
  return f;
}
function shape(s, f, extra) {
  const b = f.body || {}, cur = (f.chain || [])[f.step], last = (f.steps || [])[(f.steps || []).length - 1], res = b.result || null;
  const out = { id: f.id, site: f.site, status: f.status, name: (b.form || {}).name || '', category: (b.form || {}).category || '', asked_by: f.asked_by, asked_at: f.asked_at, sent_at: f.sent_at, decided_at: f.decided_at, updated_at: f.updated_at,
    docs: (b.docs || []).length, waits: f.status === 'pending' && cur ? FL.stepText(cur) : '', step: f.step, of: (f.chain || []).length, note: f.status === 'rejected' && last ? last.note || '' : '',
    steps: (f.steps || []).map(t => ({ stage: t.stage, ok: t.ok, name: t.name || t.by, at: t.at, note: t.note || '' })), can: FL.mayStep(s, f), mine: low(f.asked_by) === low(s.email),
    result: res ? { employee_id: res.employee_id, code: res.code, name: res.name || '', signin: res.signin || '', signin_at: res.signin_at || '', signin_email: res.signin_email || '', mailed: !!res.mailed, may_signin: !res.signin || res.signin === 'refused' } : null };
  return Object.assign(out, extra || {});
}

module.exports = function (deps) {
  const { newCodes, taken } = deps;
  // the same checks as "Add employee": the form is whole, nobody else has his mobile / e-mail
  async function check(f) {
    const b = f.body || {}, form = b.form || {}, c = R.employee(form);
    if (c.errors.length) throw fail(400, c.errors.join(' '), 'check');
    if (!c.row.email && !c.row.mobile) throw fail(400, 'E-mail or mobile number: at least one – his sign-in is made from it.', 'contact');
    if (form.whatsapp && !/^[6-9]\d{9}$/.test(form.whatsapp)) throw fail(400, 'WhatsApp number: a 10-digit mobile number.', 'whatsapp');
    const t = await taken([c.row], '');
    if (c.row.mobile && t.mobile[c.row.mobile]) throw fail(409, 'This mobile number already belongs to employee ' + t.mobile[c.row.mobile] + '.', 'mobile');
    if (c.row.email && t.email[c.row.email]) throw fail(409, 'This e-mail already belongs to employee ' + t.email[c.row.email] + '.', 'email');
    const w = b.work || {};
    if (w.places_mode === 'selected') { const okIds = (w.place_ids || []).length ? ((await db('GET', 'hr_places?select=id&site=eq.' + enc(f.site) + '&active=is.true&removed_at=is.null&id=in.(' + w.place_ids.join(',') + ')')) || []) : []; if (!okIds.length || okIds.length !== w.place_ids.length) throw fail(400, 'Work places: choose at least one place of this site, or "All places".', 'places'); }
    if ((w.reporting || []).length && ((await db('GET', 'hr_employees?select=id&status=neq.left&id=in.(' + w.reporting.join(',') + ')')) || []).length !== w.reporting.length) throw fail(400, 'Reporting persons: one of them was not found.', 'reporting');
    for (const k of ['department_id', 'designation_id']) if (c.row[k] && !UUID.test(String(c.row[k]))) throw fail(400, 'Department / designation: choose from the list.', k);
    return c;
  }
  /* THE LAST STEP APPROVED (lib/act_flows.js calls it before it writes "approved"): the employee is made. Returns what the page needs to
   * ask the Portal for his sign-in. Anything wrong (his number taken meanwhile …) stops the approval with the reason. */
  async function finish(f, s) {
    const c = await check(f), b = f.body || {}, w = b.work || {}, boss = (w.reporting || [])[0] || null, today = R.today();
    const row = Object.assign({ code: (await newCodes(1))[0], site: f.site, status: R.statusOf(c.row, ''), created_by: f.asked_by, updated_by: s.email }, c.row, { reports_to: boss });
    const made = (await db('POST', 'hr_employees', [row], 'return=representation'))[0], from = row.joined_on || today;
    await db('POST', 'hr_employment', [{ employee_id: made.id, site: f.site, department_id: row.department_id || null, designation_id: row.designation_id || null, reports_to: boss, valid_from: from, note: 'Joined', created_by: s.email }], 'return=minimal');
    if (boss) await require('./act_reporting').syncPrimary(made.id, boss, from <= today ? from : today, s.email, 'Joined').catch(() => {});
    const docs = (b.docs || []).map(d => ({ employee_id: made.id, kind: d.kind, title: d.title || '', number: d.number || '', path: d.path, mime: mimeOf(d.path), bytes: d.bytes || 1, expires_on: d.expires_on || null, issued_on: d.issued_on || null, created_by: f.asked_by }));
    if (docs.length) await db('POST', 'hr_employee_docs', docs, 'return=minimal').catch(async e => { await audit(f.site, s.email, 'New employee: his papers could not be attached', made.code, { why: String(e && e.message).slice(0, 200) }); });
    if (w.places_mode === 'selected' && (w.place_ids || []).length) await db('POST', 'hr_place_people', w.place_ids.map(p => ({ place_id: p, employee_id: made.id, created_by: s.email })), 'return=minimal').catch(() => {});
    const pay = require('./act_pay').amountOf((b.form || {}).salary);
    if (pay !== null) await db('POST', 'hr_salaries', [{ employee_id: made.id, site: f.site, pay_type: 'monthly', amount: pay, valid_from: from, note: 'Proposed when he was added', asked_by: f.asked_by }], 'return=minimal').catch(async e => { await audit(f.site, s.email, 'New employee: his proposed salary could not be kept', made.code, { why: String(e && e.message).slice(0, 200) }); });
    await audit(f.site, s.email, 'Employee added (approved)', made.code, { category: row.category, status: row.status, added_by: f.asked_by, flow: f.id, papers: docs.length });
    return { employee_id: made.id, code: made.code, name: made.name, email: made.email || '', mobile: made.mobile || '', site: f.site };
  }

  const ACT = {
    // what the form needs: the lists, this site's work places, whether AI reads
    async neSetup(s) {
      office(s);
      const [des, dep, places] = await Promise.all([db('GET', 'hr_designations?select=id,name&order=name&limit=2000'), db('GET', 'hr_departments?select=id,name&order=name&limit=2000'),
        db('GET', 'hr_places?select=id,name&site=eq.' + enc(s.site) + '&active=is.true&removed_at=is.null&order=name&limit=300')]);
      const chain = await FL.chainFor(s.site, null, 'new_employee').catch(ready);
      return { ready: true, site: s.site, site_name: (s.info && s.info.siteName) || s.site, may: power.has(s, 'emp_add'), ai: require('./ai').on() && require('./ai').sensitiveOk() && power.has(s, 'ai_read'),      /* (the audit of 21-11-2026) the form sends its photos without a kind: AI reads them only where the Super Admin allowed identity papers */ designations: des || [], departments: dep || [], places: places || [], kinds: R.DOCS.filter(d => !d.restricted).map(d => ({ key: d.key, name: d.name })),
        goes_to: chain.map(c => ({ stage: c.stage, name: c.name || c.email || 'HR office' })) };
    },
    // save a draft (new: no id). { id, form, work, docs }
    async neDraft(s, x) {
      await power.need(s, 'emp_add'); const c = clean(x), now = new Date().toISOString();
      if (x && x.id) {
        const f = await one(s, x.id, true); if (f.status !== 'draft' && f.status !== 'rejected') throw fail(409, 'It was already sent – it cannot be changed now.', 'sent');
        const body = Object.assign({}, f.body, x.form ? { form: c.form } : {}, x.work ? { work: c.work } : {}, x.docs ? { docs: docsOf(f.id, x.docs) } : {});      // only the part sent is replaced
        const done = (await db('PATCH', 'hr_flows?id=eq.' + f.id + '&status=in.(draft,rejected)', { body: body, status: 'draft', updated_at: now }, 'return=representation')) || []; if (!done.length) throw fail(409, 'It was already sent.', 'sent');
        return { ready: true, draft: shape(s, done[0], { body: done[0].body }) };
      }
      const f = (await db('POST', 'hr_flows', [{ site: s.site, kind: 'new_employee', status: 'draft', body: Object.assign(c, { docs: [] }), asked_by: s.email }], 'return=representation').catch(ready))[0];
      return { ready: true, draft: shape(s, f, { body: f.body }) };
    },
    // the place for ONE paper of a draft: { id, type, bytes } → { path, url }
    async neDocUrl(s, x) {
      await power.need(s, 'emp_add'); const f = await one(s, x && x.id, true); if (f.status !== 'draft' && f.status !== 'rejected') throw fail(409, 'It was already sent.', 'sent');
      const ext = R.DOC_TYPES[String(x.type || '')], bytes = Number(x.bytes); if (!ext) throw fail(400, 'Only a photo (JPG, PNG, WebP) or a PDF can be attached.', 'type');
      if (!(bytes > 0)) throw fail(400, 'This file is empty.', 'bytes'); if (bytes > R.DOC_MAX) throw fail(400, 'This file is ' + Math.ceil(bytes / 1048576) + ' MB – a paper can be at most 10 MB.', 'bytes');
      const path = f.id + '/' + crypto.randomBytes(12).toString('hex') + '.' + ext;
      return { path: path, url: await store.uploadUrl(path) };
    },
    // AI reads ONE photo of a draft's paper and suggests the form's fields – a suggestion only. { id, path, kind }
    async neDocRead(s, x) {
      await power.need(s, 'emp_add'); await power.need(s, 'ai_read', 'Only a person given "Read a paper with AI" reads a paper with AI.');
      const f = await one(s, x && x.id, true), path = String(x.path || ''), m = new RegExp('^' + f.id + '/[0-9a-f]{24}\\.(jpg|png|webp|pdf)$').exec(path); if (!m) throw fail(400, 'This file does not belong to this draft.', 'path');
      if (m[1] === 'pdf') throw fail(400, 'AI reads only a photo of a paper (JPG, PNG, WebP) – fill the form of a PDF by hand.', 'type');
      const AI = require('./ai'); if (!AI.on()) throw fail(400, AI.NOT_ON, 'aioff');
      AI.paperGate(x.kind && R.docKind(x.kind) ? R.docKind(x.kind).key : '');      // (the audit of 21-11-2026) an identity / bank / pay paper – or one whose kind is not said – is not sent to the AI service
      const url = await store.link(path, 120); if (!url) throw fail(400, 'The file did not arrive – choose it again.', 'path');
      let buf; try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(String(r.status)); buf = Buffer.from(await r.arrayBuffer()); } catch (er) { throw fail(503, 'The photo could not be opened – try again.', 'net'); }
      if (buf.length > 5 * 1048576) throw fail(400, 'This photo is bigger than 5 MB – AI does not read it. Fill its form by hand.', 'size');
      const kinds = R.DOCS.filter(d => !d.restricted && d.key !== 'photo'), mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[m[1]], want = x.kind ? R.docKind(x.kind) : null;
      const a = await AI.call({ s: s, purpose: 'ocr', image: { mime: mime, base64: buf.toString('base64') }, max_tokens: 500,
        system: 'You read one photo of an Indian HR paper of a person who is joining a company. Say which paper it is – "kind" is exactly one of: ' + kinds.map(d => d.key + ' (' + d.name + ')').join(', ') + '; use "" when you cannot tell. ' +
          'Answer ONLY with JSON: {"kind": "", "name": "", "number": "", "date_of_birth": "DD-MM-YYYY", "gender": "", "address": "", "issued_on": "DD-MM-YYYY", "expires_on": "DD-MM-YYYY", "readable": true, "note": ""}. ' +
          '"number" is the paper\'s own number (Aadhaar number, PAN, licence number, the bank account number of a passbook or cheque). "gender" is male, female or "". Copy only what is printed; leave a field "" when it is not on the paper or not clear. Never guess.',
        text: want ? 'It should be: ' + want.name + '. Read it.' : 'Read this paper.' });
      const j = AI.json(a.text) || {}, k = kinds.filter(d => d.key === String(j.kind || '').toLowerCase())[0] || null, got = { name: String(j.name || '').slice(0, 80), number: String(j.number || '').slice(0, 40).toUpperCase(), date_of_birth: R.date(j.date_of_birth) || '', gender: ['male', 'female'].indexOf(String(j.gender || '').toLowerCase()) > -1 ? String(j.gender).toLowerCase() : '', address: String(j.address || '').slice(0, 300), issued_on: R.date(j.issued_on) || '', expires_on: R.date(j.expires_on) || '' };
      if (got.issued_on > R.today()) got.issued_on = '';
      await audit(s.site, s.email, 'AI read a paper', 'a new employee\'s draft ' + (k ? k.key : '?'), { readable: j.readable !== false });      // (never the numbers)
      return { kind: k ? k.key : '', kind_name: k ? k.name : '', readable: j.readable !== false && !!AI.json(a.text), note: String(j.note || '').slice(0, 300), read: got, warning: 'A suggestion only – look at the paper and check the form.' };
    },
    // send it on its steps. { id }
    async neSend(s, x) {
      await power.need(s, 'emp_add'); const f = await one(s, x && x.id, true); if (f.status !== 'draft' && f.status !== 'rejected') throw fail(409, 'It was already sent.', 'sent');
      await check(f);
      const docs = (f.body.docs || []), there = docs.length ? await store.links(docs.map(d => d.path), 60) : {}; if (docs.some(d => !there[d.path])) throw fail(400, 'A paper did not arrive – attach it again.', 'docs');
      const chain = await FL.chainFor(f.site, null, 'new_employee'), now = new Date().toISOString();
      const done = (await db('PATCH', 'hr_flows?id=eq.' + f.id + '&status=in.(draft,rejected)', { status: 'pending', chain: chain, step: 0, steps: (f.steps || []).concat(f.status === 'rejected' ? [{ stage: 'sent', ok: true, by: low(s.email), name: (s.info && s.info.name) || s.email, at: now, note: 'Put right and sent again' }] : []), sent_at: now, updated_at: now }, 'return=representation')) || []; if (!done.length) throw fail(409, 'It was already sent.', 'sent');
      await audit(f.site, s.email, 'New employee sent for verification', f.body.form.name, { flow: f.id, waits: FL.stepText(chain[0]), papers: docs.length });
      return { ready: true, draft: shape(s, done[0]) };
    },
    // { tab: 'mine' (added by me) | 'all' (this site – the HR office) }
    async neList(s, x) {
      office(s); const all = !!(x && x.tab === 'all') && (s.role === 'super' || power.has(s, 'join_approve') || power.has(s, 'emp_add'));
      const rows = (await db('GET', 'hr_flows?select=' + FLOW + '&kind=eq.new_employee&' + (all ? 'site=eq.' + enc(s.site) + '&status=neq.draft' : 'asked_by=eq.' + enc(s.email)) + '&order=updated_at.desc&limit=300').catch(ready)) || [];
      return { ready: true, tab: all ? 'all' : 'mine', rows: rows.map(f => shape(s, f)) };
    },
    // one with its form and papers. { id }
    async neOpen(s, x) {
      office(s); let f = await one(s, x && x.id, false);
      if (!(low(f.asked_by) === low(s.email) || s.role === 'super' || FL.mayStep(s, f) || (s.site === f.site && (power.has(s, 'join_approve') || power.has(s, 'emp_add'))) || (f.chain || []).some(c => c.email === low(s.email)))) throw fail(403, 'This is not yours to see.', 'role');
      const docs = (f.body.docs || []), links = docs.length ? await store.links(docs.map(d => d.path), 900) : {};
      const seePay = low(f.asked_by) === low(s.email) || s.role === 'super' || power.has(s, 'salary_see'); if (!seePay && f.body.form) f = Object.assign({}, f, { body: Object.assign({}, f.body, { form: Object.assign({}, f.body.form, { salary: '' }) }) });
      const rep = (f.body.work || {}).reporting || [], people = rep.length ? ((await db('GET', 'hr_employees?select=id,code,name,site&id=in.(' + rep.join(',') + ')')) || []) : [];
      return { ready: true, draft: shape(s, f, { body: Object.assign({}, f.body, { docs: docs.map(d => Object.assign({}, d, { url: links[d.path] || '', name: (R.docKind(d.kind) || {}).name || d.kind })) }), reporting: rep.map(i => people.find(p => p.id === i)).filter(Boolean) }) };
    },
    // the adder takes a draft / a waiting one back for good. { id }
    async neCancel(s, x) {
      await power.need(s, 'emp_add'); const f = await one(s, x && x.id, true); if (['draft', 'rejected', 'pending'].indexOf(f.status) < 0) throw fail(409, 'It was already decided.', 'decided');
      const done = (await db('PATCH', 'hr_flows?id=eq.' + f.id + '&status=in.(draft,rejected,pending)', { status: 'cancelled', decided_at: new Date().toISOString(), updated_at: new Date().toISOString() }, 'return=representation')) || []; if (!done.length) throw fail(409, 'It was already decided.', 'decided');
      await audit(f.site, s.email, 'New employee: taken back', (f.body.form || {}).name || '', { flow: f.id });
      return { ready: true };
    },
    /* what the PORTAL answered about his sign-in (the page asked it – its api/hrlogin with "mail"):
     * { id, state: 'made' | 'has' | 'refused', why, mailed, mail_why }. Only the answer is kept – never a secret word. */
    async neSignin(s, x) {
      office(s); const f = await one(s, x && x.id, false); if (f.status !== 'approved' || !(f.body.result || {}).employee_id) throw fail(400, 'He is not approved yet.', 'state');
      if (s.role !== 'super' && !(s.site === f.site && (s.ho ? s.site_role : s.role) === 'admin')) throw fail(403, 'Only the HR Admin of the site or the Super Admin gives a sign-in.', 'role');
      const state = ['made', 'has', 'refused'].indexOf(x.state) > -1 ? x.state : ''; if (!state) throw fail(400, 'What did the Portal answer?', 'state');
      const res = Object.assign({}, f.body.result), e = ((await db('GET', 'hr_employees?select=id,code,name,email,mobile&id=eq.' + res.employee_id)) || [])[0] || {};
      if (res.signin === 'made' || res.signin === 'has') return { ready: true, draft: shape(s, f) };      // told before: kept as it is
      Object.assign(res, { signin: state, signin_at: new Date().toISOString(), signin_by: s.email, signin_email: e.email || (e.mobile ? e.mobile + ' (mobile number)' : ''), signin_why: R.str(x.why, 200), mailed: state === 'made' && x.mailed === true, mail_why: R.str(x.mail_why, 120) });
      const done = (await db('PATCH', 'hr_flows?id=eq.' + f.id, { body: Object.assign({}, f.body, { result: res }), updated_at: new Date().toISOString() }, 'return=representation')) || [];
      await audit(f.site, s.email, 'New employee: sign-in ' + state, e.code || '', { flow: f.id, mailed: res.mailed, why: res.signin_why || res.mail_why || undefined });
      return { ready: true, draft: shape(s, done[0] || f) };
    },
  };
  return { ACT, SELF: [], finish, check };
};
