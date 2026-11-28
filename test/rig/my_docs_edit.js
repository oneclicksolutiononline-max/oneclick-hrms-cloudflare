// RIG ONLY – (21-11-2026) the employee's OWN papers after "no verification": attached = there (an app of before reads "verified"),
// he edits the number and dates, changes the file, deletes it – also one HR had verified before. Straight at the actions, against
// the local test database (never live).     timeout 120 node test/rig/my_docs_edit.js     (a made-up person)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { db } = require('../../lib/db');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr'), tag = 'MD' + Date.now().toString(36).toUpperCase().slice(-5), site = tag, mail = 'own.' + tag.toLowerCase() + '@rig.test';
  const SU = { site: site, email: 'super.' + tag.toLowerCase() + '@rig.test', name: 'Rig super', role: 'super', info: { sites: [{ code: site, name: site, role: 'super' }] } }, ME = { site: site, email: mail, name: 'Own Papers', role: 'self', info: {} };
  await ACT.empSave(SU, { name: 'Own Papers', category: 'driver', mobile: '9' + String(Date.now()).slice(-9), dob: '1991-01-01', email: mail });
  const emp = ((await db('GET', 'hr_employees?select=id&site=eq.' + site)) || [])[0], path = () => emp.id + '/' + require('crypto').randomBytes(12).toString('hex') + '.pdf';
  const put = async (kind, extra) => (await db('POST', 'hr_employee_docs', [Object.assign({ employee_id: emp.id, kind: kind, title: '', number: 'OLD1', path: path(), mime: 'application/pdf', bytes: 100, created_by: mail }, extra || {})], 'return=representation'))[0];
  const lic = await put('licence', { status: 'verified', verified_by: 'hr@rig.test', expires_on: '2030-01-01' }), pan = await put('pan'), old = await put('aadhaar', { status: 'rejected', verify_note: 'not clear' });
  let r = await ACT.myDocs(ME); const st = k => r.docs.find(d => d.kind === k).status;
  ok(st('pan') === 'verified' && st('licence') === 'verified' && st('aadhaar') === 'rejected', 'attached = there (read as done by an app of before); a paper rejected before still says so: ' + [st('pan'), st('licence'), st('aadhaar')].join(', '));
  r = await ACT.myDocEdit(ME, { doc: lic.id, number: 'mh04 2011', issued_on: '2011-08-15', expires_on: '2031-08-14' }); const row = ((await db('GET', 'hr_employee_docs?select=number,expires_on,issued_on&id=eq.' + lic.id)) || [])[0];
  ok(r.changed.length === 3 && row.number === 'MH04 2011' && String(row.expires_on).slice(0, 10) === '2031-08-14', 'he edits his own paper – also one verified before: ' + r.changed.join(', '));
  r = await ACT.myDocEdit(ME, { doc: lic.id, number: 'MH04 2011', issued_on: '2011-08-15', expires_on: '2031-08-14' }); ok(r.changed.length === 0, 'nothing changed: nothing written');
  let e = await ACT.myDocEdit(ME, { doc: lic.id, number: 'X', issued_on: '2031-01-01', expires_on: '2031-08-14' }).then(() => null, x => x); ok(e && e.code === 'issued_on', 'a date in the future is refused');
  const other = ((await db('GET', 'hr_employee_docs?select=id&employee_id=neq.' + emp.id + '&active=is.true&limit=1')) || [])[0];
  if (other) { e = await ACT.myDocEdit(ME, { doc: other.id, number: 'X' }).then(() => null, x => x); ok(e && e.status === 404, 'another person\'s paper: not found'); }
  r = await ACT.myDocDelete(ME, { doc: lic.id }); const gone = ((await db('GET', 'hr_employee_docs?select=active,removed_by,removed_reason&id=eq.' + lic.id)) || [])[0];
  ok(r.ok && gone.active === false && gone.removed_by === mail && /himself/.test(gone.removed_reason), 'he deletes it: it leaves his list and stays in the record (who, why)');
  r = await ACT.myDocs(ME); ok(!r.docs.some(d => d.id === lic.id) && r.docsMissing.some(x => /Driving licence/.test(x)), 'not in his list any more – asked of him again (a driver)');
  ok((await ACT.docEdit(SU, { doc: pan.id, number: 'abcde1234f', issued_on: '', expires_on: '' })).changed.join() === 'number', 'the HR office edits a paper too');
  const b = await ACT.docsBoard(SU, {}); ok(b.rows[0].cells.pan === 'ok' && b.rows[0].cells.aadhaar === 'rej' && b.counts.waiting === 0, 'the board: attached = there; rejected before = to attach again');
  console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
