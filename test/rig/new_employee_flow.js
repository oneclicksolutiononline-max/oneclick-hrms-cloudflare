// RIG ONLY – (21-11-2026, step 21) a new employee sent for verification: a draft with papers, sent on the site's steps, rejected → put
// right → sent again → verified → approved: the employee is made with his code, papers, work place and reporting person; what the Portal
// answered about his sign-in is kept and the mail is tried. Straight at the actions, against the local test database (never live).
//   timeout 200 node test/rig/new_employee_flow.js     (a made-up person)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { db } = require('../../lib/db');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr'), tag = 'NE' + Date.now().toString(36).toUpperCase().slice(-5), site = tag, m = k => k + '.' + tag.toLowerCase() + '@rig.test';
  const SU = { site: site, email: m('super'), name: 'Rig super', role: 'super', info: { sites: [{ code: site, name: site, role: 'super' }] } };
  const hr = (k, role, can) => ({ site: site, email: m(k), name: 'HR ' + k, role: role, info: { sites: [{ code: site, name: site, role: role }], acc: true, can: can } }), self = k => ({ site: site, email: m(k), name: k, role: 'self', info: {} });
  const ADD = hr('adder', 'user', ['emp_add', 'doc_upload']), ADM = hr('admin', 'admin', ['emp_add', 'join_approve', 'emp_reporting', 'review']);
  const no = p => p.then(() => null, e => e), mob = () => '9' + String(Date.now() + Math.floor(Math.random() * 1e6)).slice(-9);
  for (const k of ['verify', 'approve', 'boss']) await ACT.empSave(SU, { name: 'Rig ' + k, category: 'staff', mobile: mob(), dob: '1990-01-01', email: m(k) });
  const E = async k => ((await db('GET', 'hr_employees?select=id,code,site,reports_to,status&email=eq.' + encodeURIComponent(m(k)))) || [])[0];
  await ACT.placeSave(SU, { name: 'Camp ' + tag, shape: 'circle', lat: 13.0, lng: 74.0, radius_m: 100, scope: 'site' }); const place = ((await db('GET', 'hr_places?select=id&site=eq.' + site)) || [])[0];
  await ACT.apprSet(SU, { verify: [(await E('verify')).id], approve: [(await E('approve')).id] });      // the SITE's own steps
  let r = await ACT.neSetup(ADD); ok(r.may && r.goes_to.length === 2 && r.goes_to[0].name === 'Rig verify' && r.places.length === 1, 'the form knows where it goes: ' + r.goes_to.map(x => x.stage + ' ' + x.name).join(' → '));
  let e = await no(ACT.neDraft(hr('nobody', 'user', []), { form: { name: 'X' } })); ok(e && e.status === 403, 'who may not add an employee cannot start a draft');
  r = await ACT.neDraft(ADD, { form: { name: 'Vijay Ramesh Nikam' } }); const id = r.draft.id; ok(r.draft.status === 'draft', 'a draft with only a name is kept');
  e = await no(ACT.neSend(ADD, { id: id })); ok(e && e.code === 'check', 'a half-filled draft cannot be sent: ' + (e && e.message.slice(0, 70)));
  const u = await ACT.neDocUrl(ADD, { id: id, type: 'image/jpeg', bytes: 2000 }); const up = await fetch(u.url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: Buffer.alloc(2000, 1) }); ok(up.ok && u.path.indexOf(id + '/') === 0, 'a paper is kept under the draft\'s own folder');
  const mobile = mob(), form = { name: 'Vijay Ramesh Nikam', category: 'staff', gender: 'male', dob: '1996-06-14', mobile: mobile, email: m('vijay'), joined_on: '2026-11-24', whatsapp: mobile };
  r = await ACT.neDraft(ADD, { id: id, form: form, work: { places_mode: 'selected', place_ids: [place.id], reporting: [(await E('boss')).id] }, docs: [{ kind: 'aadhaar', path: u.path, number: 'xxxx xxxx 4521', bytes: 2000 }, { kind: 'pan', path: 'someone-else/000000000000000000000000.jpg', bytes: 5 }] });
  ok(r.draft.docs === 1 && r.draft.body.docs[0].number === 'XXXX XXXX 4521', 'saved again with the form, the work and ONE paper (a file of somebody else is not taken)');
  e = await no(ACT.neDraft(ADM, { id: id, form: form })); ok(e && e.status === 403, 'another person cannot change his draft');
  r = await ACT.neSend(ADD, { id: id }); ok(r.draft.status === 'pending' && /Verify: Rig verify/.test(r.draft.waits), 'sent: ' + r.draft.waits);
  e = await no(ACT.neDraft(ADD, { id: id, form: form })); ok(e && e.code === 'sent', 'not changed while it is on its steps');
  ok((await ACT.flowList(self('verify'), { tab: 'waiting' })).rows.some(x => x.id === id && x.what === 'New employee' && x.name === 'Vijay Ramesh Nikam'), 'the verifier has it under Waiting');
  r = await ACT.flowDecide(self('verify'), { id: id, ok: false, note: 'PAN photo not clear' }); ok(r.flow.status === 'rejected', 'rejected with the reason');
  r = await ACT.neList(ADD, { tab: 'mine' }); ok(r.rows[0].status === 'rejected' && r.rows[0].note === 'PAN photo not clear', '"Added by me" shows the reject and why');
  await ACT.neDraft(ADD, { id: id, form: form }); r = await ACT.neSend(ADD, { id: id }); ok(r.draft.status === 'pending' && r.draft.step === 0, 'put right and sent again – from the first step');
  r = await ACT.flowDecide(self('verify'), { id: id, ok: true }); ok(r.flow.status === 'pending' && !r.made, 'verified – nobody is made yet'); ok(!(await E('vijay')), 'no employee before the last step');
  r = await ACT.flowDecide(self('approve'), { id: id, ok: true }); const emp = await E('vijay');
  ok(r.flow.status === 'approved' && r.made && r.made.code === emp.code && emp.site === site && emp.reports_to === (await E('boss')).id, 'the last step approved → the employee is made: ' + emp.code + ' (' + emp.status + '), reporting to the person chosen');
  const docs = (await db('GET', 'hr_employee_docs?select=kind,number,path&employee_id=eq.' + emp.id)) || [], pp = (await db('GET', 'hr_place_people?select=place_id&employee_id=eq.' + emp.id)) || [];
  ok(docs.length === 1 && docs[0].kind === 'aadhaar' && pp.length === 1 && pp[0].place_id === place.id, 'his paper is attached and his work place given');
  e = await no(ACT.neSignin(ADD, { id: id, state: 'made' })); ok(e && e.status === 403, 'an HR User does not give a sign-in');
  r = await ACT.neSignin(ADM, { id: id, state: 'made', mailed: true }); ok(r.draft.result.signin === 'made' && r.draft.result.mailed === true && r.draft.result.may_signin === false, 'what the Portal answered is kept: made, letter sent');
  r = await ACT.neList(ADD, { tab: 'mine' }); const mine = r.rows.find(x => x.id === id); ok(mine.result.code === emp.code && mine.result.signin_email === m('vijay') && mine.result.name === 'Vijay Ramesh Nikam' && !('first_password' in mine.result), '"Added by me": his code and his sign-in e-mail – HR\'s server gives no secret word');
  const whole = JSON.stringify((await db('GET', 'hr_flows?select=body&id=eq.' + id))[0]); ok(whole.indexOf('@1234') < 0, 'nothing of it is kept in the database');
  // the adder cannot give the last approval of his own; nobody set = the HR office
  const site2 = 'N2' + tag.slice(2), SU2 = Object.assign({}, SU, { site: site2, info: { sites: [{ code: site2, name: site2, role: 'super' }] } }), ADM2 = Object.assign({}, ADM, { site: site2 });
  r = await ACT.neDraft(ADM2, { form: Object.assign({}, form, { name: 'Second Person', mobile: mob(), email: m('second'), salary: '25,000' }) }); ok(r.draft.id && (await ACT.neOpen(ADM2, { id: r.draft.id })).draft.body.form.salary === '25000', 'the month\'s salary he proposes is kept with the draft'); r = await ACT.neSend(ADM2, { id: r.draft.id }); ok(/HR office/.test(r.draft.waits), 'no steps set on the site: it waits for the HR office');
  e = await no(ACT.flowDecide(ADM2, { id: r.draft.id, ok: true })); ok(e && e.code === 'self', 'the one who added him cannot give the last approval himself');
  const again = await ACT.neDraft(ADM2, { form: Object.assign({}, form, { name: 'Same Number', email: m('same') }) }); e = await no(ACT.neSend(ADM2, { id: again.draft.id })); ok(e && e.code === 'mobile', 'a mobile number of an employee of today is refused when sending');
  r = await ACT.flowDecide(SU2, { id: r.draft.id, ok: true }); ok(r.flow.status === 'approved' && r.made.code, 'the Super Admin approves it: ' + r.made.code);
  const sal = (await db('GET', 'hr_salaries?select=pay_type,amount,status,asked_by&employee_id=eq.' + r.made.employee_id)) || []; ok(sal.length === 1 && sal[0].pay_type === 'monthly' && +sal[0].amount === 25000 && sal[0].status === 'pending' && sal[0].asked_by === ADM2.email, 'his proposed salary waits for the HO HR – asked by the one who added him');
  console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
