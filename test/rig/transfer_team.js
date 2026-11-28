// RIG ONLY – (21-11-2026, step 21) Our team and a transfer the new site accepts. Straight at the actions, against the local test
// database (never live).     timeout 200 node test/rig/transfer_team.js     (made-up people)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { db } = require('../../lib/db'), crypto = require('crypto');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr'), T = require('../../lib/act_team'), tag = Date.now().toString(36).toUpperCase().slice(-5), A = 'TA' + tag, B = 'TB' + tag, m = k => k + '.' + tag.toLowerCase() + '@rig.test';
  const sup = site => ({ site: site, email: m('super'), name: 'Rig super', role: 'super', info: { sites: [{ code: A, name: A, role: 'super' }, { code: B, name: B, role: 'super' }] } }), self = (k, site) => ({ site: site, email: m(k), name: k, role: 'self', info: {} });
  const no = p => p.then(() => null, e => e), mob = () => '9' + String(Date.now() + Math.floor(Math.random() * 1e6)).slice(-9);
  const today = require('../../lib/rules').today(), D = require('../../lib/day'), dob = (today.slice(0, 4) - 30) + today.slice(4);
  await ACT.empSave(sup(A), { name: 'Move ' + tag, category: 'operator', mobile: mob(), dob: dob, email: m('move') }); await ACT.empSave(sup(B), { name: 'Boss ' + tag, category: 'staff', mobile: mob(), dob: '1985-03-03', email: m('boss') });
  const E = async k => ((await db('GET', 'hr_employees?select=id,site,reports_to&email=eq.' + encodeURIComponent(m(k)))) || [])[0], mv = await E('move'), boss = await E('boss');
  await ACT.placeSave(sup(A), { name: 'A camp ' + tag, shape: 'circle', lat: 15.0, lng: 74.0, radius_m: 100, scope: 'site' });
  await ACT.placeSave(sup(B), { name: 'B camp ' + tag, shape: 'circle', lat: 15.5, lng: 74.0, radius_m: 100, scope: 'site' }); await ACT.placeSave(sup(B), { name: 'B plant ' + tag, shape: 'circle', lat: 15.6, lng: 74.0, radius_m: 100, scope: 'site' });
  const bp = (await db('GET', 'hr_places?select=id,name&site=eq.' + B + '&order=name')) || [];
  // OUR TEAM
  let r = await ACT.teamAll(self('move', A), { q: 'Move ' + tag }); const me = r.people[0];
  ok(r.people.length === 1 && me.site === A && me.mobile && me.email === m('move') && me.age === 30 && me.birthday && !('dob' in me) && r.sites.some(x => x.code === B), 'Our team for an employee: name, site, mobile, e-mail, birthday ' + me.birthday + ', age ' + me.age + ' – never the year; the other site is there too');
  ok(r.birthdays.some(b => b.id === mv.id && b.today), 'his birthday today is in "Birthdays"'); ok((await ACT.teamAll(self('move', A), { site: B, q: tag })).people.some(p => p.name === 'Boss ' + tag), 'the people of another site are shown');
  // TRANSFER
  r = await ACT.transferSetup(sup(A)); ok(r.sites.some(x => x.code === B) && !r.sites.some(x => x.code === A), 'every other site can be chosen');
  let e = await no(ACT.transferSend(sup(A), { id: mv.id, to_site: B, mode: 'days', reason: 'Paver work' })); ok(e && e.code === 'to_day', '"some days" needs the last day');
  e = await no(ACT.transferSend(sup(A), { id: mv.id, to_site: A, mode: 'permanent', reason: 'x y z' })); ok(e && e.code === 'to_site', 'not to his own site');
  r = await ACT.transferSend(sup(A), { id: mv.id, to_site: B, mode: 'days', to_day: D.addDays(today, 5), reason: 'Paver work at ' + B }); const tid = r.transfer.id; ok(r.transfer.status === 'sent' && r.transfer.travel === true, 'sent – he is on his way');
  e = await no(ACT.transferSend(sup(A), { id: mv.id, to_site: B, mode: 'permanent', reason: 'again' })); ok(e && e.code === 'open', 'not sent twice');
  ok((await E('move')).site === A, 'he is still his old site\'s until the new site accepts');
  // on the way: a work place of ANY site
  const punch = async (S, kind, lat) => { const cid = crypto.randomBytes(12).toString('hex'), u = await ACT.selfieUrl(S, { client_id: cid }); const x = await fetch(u.url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: Buffer.from('rig') }); if (!x.ok) throw new Error('selfie ' + x.status);
    return ACT.punch(S, { client_id: cid, kind: kind, lat: lat, lng: 74.0, accuracy_m: 10, device: { id: 'rig-device-move-' + tag, model: 'Rig', os: 'A' } }); };
  r = await punch(self('move', A), 'in', 15.0); ok(r.punch.status === 'ok', 'IN at the old site\'s place');
  r = await punch(self('move', A), 'out', 15.5); ok(r.punch.status === 'ok' && /B camp/.test(r.place), 'OUT at the NEW site\'s place while the transfer is on its way: ' + r.place);
  // the new site
  r = await ACT.transferList(sup(B), { dir: 'in' }); ok(r.rows.some(t => t.id === tid && t.employee.name === 'Move ' + tag), 'the new site sees him coming'); ok((await ACT.transferSetup(sup(B))).coming >= 1, 'counted as coming');
  r = await ACT.transferOpen(sup(B), { id: tid }); ok(r.may_accept && r.person.mobile && r.places.length === 2 && Array.isArray(r.papers), 'opened: his record, papers (' + r.papers.length + '), this site\'s ' + r.places.length + ' work places');
  e = await no(ACT.transferAccept(sup(A), { id: tid })); ok(e && e.code === 'site', 'the old site cannot accept it');
  e = await no(ACT.transferAccept(sup(B), { id: tid, places_mode: 'selected', place_ids: [] })); ok(e && e.code === 'places', '"selected" needs a place');
  r = await ACT.transferAccept(sup(B), { id: tid, start_day: today, places_mode: 'selected', place_ids: [bp.find(p => /plant/.test(p.name)).id], reporting: [boss.id] }); const now = await E('move');
  ok(r.transfer.status === 'accepted' && now.site === B && now.reports_to === boss.id, 'accepted: he is the new site\'s employee from that day, reporting to the person chosen');
  const emp = ((await db('GET', 'hr_employment?select=site,valid_from,valid_to&employee_id=eq.' + mv.id + '&order=valid_from,created_at')) || []); ok(emp.length === 2 && emp[0].site === A && emp[0].valid_to === today && emp[1].site === B && !emp[1].valid_to, 'his postings: ' + emp.map(x => x.site + ' ' + x.valid_from + '→' + (x.valid_to || '')).join(' | '));
  const AT = require('../../lib/act_attend'), full = ((await db('GET', 'hr_employees?select=*&id=eq.' + mv.id)) || [])[0], pl = await AT.placesOf(full, today); ok(pl.length === 1 && /B plant/.test(pl[0].name), 'now only the selected place of the new site counts: ' + pl.map(p => p.name).join(', '));
  e = await no(ACT.transferAccept(sup(B), { id: tid })); ok(e && e.code === 'decided', 'not accepted twice');
  // some days: the day after the last day he is back
  await db('PATCH', 'hr_transfers?id=eq.' + tid, { to_day: D.addDays(today, -1), from_day: D.addDays(today, -3), start_day: D.addDays(today, -2) }, 'return=minimal');      // (the rig only: as if the days were over)
  r = await T.returnDue(); const back = await E('move'); ok(r.back >= 1 && back.site === A, 'the last day is over: he is back at ' + back.site + ' by itself');
  // a reject: he stays
  r = await ACT.transferSend(sup(A), { id: mv.id, to_site: B, mode: 'permanent', reason: 'Permanent now' }); e = await no(ACT.transferReject(sup(B), { id: r.transfer.id, reason: '' })); ok(e && e.code === 'reason', 'a reject asks for the reason');
  const rj = await ACT.transferReject(sup(B), { id: r.transfer.id, reason: 'No work for him here now' }); ok(rj.transfer.status === 'rejected' && (await E('move')).site === A, 'rejected with the reason: he stays where he was');
  r = await ACT.transferList(sup(A), { dir: 'out' }); ok(r.rows.length === 2 && r.rows[0].status === 'rejected' && r.rows[0].reject_reason, 'the sender sees both and why the second was rejected');
  console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
