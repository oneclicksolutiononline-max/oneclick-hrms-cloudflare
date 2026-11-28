// RIG ONLY – (21-11-2026, step 21) a punch from OUTSIDE a work place: refused without the reason and the proof; with them it is kept and
// WAITS; the people set for the person decide STEP BY STEP (verify, then approve); it counts only after the last step; a reject = it
// does not count. Straight at the actions, against the local test database (never live).   timeout 150 node test/rig/outside_punch.js
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { db } = require('../../lib/db'), crypto = require('crypto');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr'), tag = 'OP' + Date.now().toString(36).toUpperCase().slice(-5), site = tag, m = k => k + '.' + tag.toLowerCase() + '@rig.test';
  const SU = { site: site, email: m('super'), name: 'Rig super', role: 'super', info: { sites: [{ code: site, name: site, role: 'super' }] } }, self = k => ({ site: site, email: m(k), name: k, role: 'self', info: {} });
  const no = (p) => p.then(() => null, e => e), mob = () => '9' + String(Date.now() + Math.floor(Math.random() * 1e6)).slice(-9);
  for (const k of ['worker', 'verify', 'approve', 'other']) await ACT.empSave(SU, { name: 'Rig ' + k, category: 'staff', mobile: mob(), dob: '1990-01-01', email: m(k) });
  const emps = (await db('GET', 'hr_employees?select=id,email&site=eq.' + site)) || [], E = k => emps.find(e => e.email === m(k)), W = self('worker'), V = self('verify'), A = self('approve'), O = self('other');
  await ACT.placeSave(SU, { name: 'Camp ' + tag, shape: 'circle', lat: 17.0, lng: 74.0, radius_m: 100, scope: 'site' });
  // who verifies / approves – person by person
  let e = await no(ACT.apprSet(SU, { id: E('worker').id, verify: [E('verify').id], approve: [E('verify').id] })); ok(e && e.code === 'twice', 'the same person on both steps is refused');
  e = await no(ACT.apprSet(SU, { id: E('worker').id, verify: [E('worker').id], approve: [] })); ok(e && e.code === 'self', 'a person is not put on his own steps');
  let r = await ACT.apprSet(SU, { id: E('worker').id, verify: [E('verify').id], approve: [E('approve').id] }); ok(r.uses === 'own' && r.own.verify[0].name === 'Rig verify' && r.own.approve[0].name === 'Rig approve', 'set for the person: verify, then approve');
  const put = async (S, kind, ext, type) => { const u = await ACT.proofUrl(S, { kind: kind, ext: ext }); const x = await fetch(process.env.SUPABASE_URL + '/storage/v1' + u.url.replace(/^.*\/storage\/v1/, ''), { method: 'PUT', headers: { 'Content-Type': type, 'x-upsert': 'false' }, body: Buffer.from('rig-' + kind), signal: AbortSignal.timeout(15000) }); if (!x.ok) throw new Error('upload ' + x.status + ' ' + await x.text()); return u.path; };
  const punch = async (S, kind, lat, outside) => { const cid = crypto.randomBytes(12).toString('hex'), u = await ACT.selfieUrl(S, { client_id: cid });
    const x = await fetch(process.env.SUPABASE_URL + '/storage/v1' + u.url.replace(/^.*\/storage\/v1/, ''), { method: 'PUT', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: Buffer.from('rig-selfie'), signal: AbortSignal.timeout(15000) }); if (!x.ok) throw new Error('selfie ' + x.status);
    return ACT.punch(S, Object.assign({ client_id: cid, kind: kind, lat: lat, lng: 74.0, accuracy_m: 10, device: { id: 'rig-device-' + S.email, model: 'Rig', os: 'A' } }, outside ? { outside: outside } : {})); };
  r = await punch(W, 'in', 17.0); ok(r.punch.status === 'ok' && !r.punch.outside, 'IN inside the work place: as always');
  e = await no(punch(W, 'out', 17.03)); ok(e && e.code === 'outside' && e.extra !== undefined ? true : e && e.code === 'outside', 'OUT 3 km away without a reason: refused as before (' + (e && e.message.slice(0, 60)) + ')');
  e = await no(punch(W, 'out', 17.03, { reason: 'short', photos: [] })); ok(e && e.code === 'reason', 'a reason is compulsory');
  e = await no(punch(W, 'out', 17.03, { reason: 'The truck broke down at Km 61, I stayed with it.', photos: [] })); ok(e && e.code === 'photo', 'a proof photo is compulsory');
  e = await no(punch(W, 'out', 17.03, { reason: 'The truck broke down at Km 61, I stayed with it.', photos: [{ path: E('other').id + '/2026-11-21/pabc12345678.jpg' }] })); ok(e && e.code === 'photo', 'another person\'s file is not his proof');
  const photo = await put(W, 'photo', 'jpg', 'image/jpeg'), voice = await put(W, 'voice', 'm4a', 'audio/mp4');
  const before = ((await db('GET', 'hr_punches?select=id&employee_id=eq.' + E('worker').id)) || []).length;
  r = await punch(W, 'out', 17.03, { reason: 'The truck broke down at Km 61, I stayed with it.', voice: voice, photos: [{ path: photo, at: new Date().toISOString(), lat: 17.03, lng: 74.0 }] });
  ok(r.punch.status === 'review' && r.punch.outside === true && /Verify: Rig verify/.test(r.waits), 'with reason + photo: kept, waiting – ' + r.waits);
  const pr = ((await db('GET', 'hr_punches?select=id,inside,distance_m,flags,status&id=eq.' + r.punch.id)) || [])[0]; ok(pr.inside === false && pr.distance_m > 3000 && pr.flags.outside === true && ((await db('GET', 'hr_punches?select=id&employee_id=eq.' + E('worker').id)) || []).length === before + 1, 'the punch itself is kept as every punch, marked outside (' + pr.distance_m + ' m)');
  e = await no(ACT.punchReview(SU, { id: r.punch.id, decision: 'accepted' })); ok(e && e.code === 'flow', 'the old "doubtful punches" decision does not decide it');
  r = await ACT.myFlows(W); const fid = r.rows[0].id; ok(r.rows.length === 1 && r.rows[0].status === 'pending' && r.rows[0].of === 2 && r.rows[0].distance, 'he sees it pending, ' + r.rows[0].distance + ' from ' + r.rows[0].place);
  ok((await ACT.flowList(A, { tab: 'waiting' })).rows.length === 0 && (await ACT.flowCount(A)).waiting === 0, 'the approver does not have it yet – step by step');
  r = await ACT.flowList(V, { tab: 'waiting' }); ok(r.rows.length === 1 && r.rows[0].can === true && (await ACT.flowCount(V)).waiting === 1, 'the verifier has it under Waiting');
  e = await no(ACT.flowDecide(A, { id: fid, ok: true })); ok(e && e.code === 'step', 'the approver cannot jump the verifier: ' + (e && e.message));
  e = await no(ACT.flowOpen(O, { id: fid })); ok(e && e.status === 403, 'somebody else cannot open it');
  e = await no(ACT.flowDecide(W, { id: fid, ok: true })); ok(e && (e.code === 'step' || e.code === 'self'), 'he cannot decide his own');
  r = await ACT.flowOpen(V, { id: fid }); ok(r.flow.photo_list.length === 1 && /^http|^\//.test(r.flow.photo_list[0].url) && r.flow.voice_url && r.flow.near[0].distance_m > 3000 && r.flow.selfie_url, 'the verifier sees the reason, the photo, the voice and how far the nearest place was: ' + r.flow.near[0].name + ' ' + r.flow.near[0].distance);
  e = await no(ACT.flowDecide(V, { id: fid, ok: false, note: '' })); ok(e && e.code === 'note', 'a reject asks for the reason');
  r = await ACT.flowDecide(V, { id: fid, ok: true }); ok(r.flow.status === 'pending' && r.flow.step === 1 && /Approve: Rig approve/.test(r.flow.waits), 'verified → now it ' + r.flow.waits);
  ok(((await db('GET', 'hr_punch_reviews?select=id&punch_id=eq.' + pr.id)) || []).length === 0, 'not counted yet');
  ok((await ACT.flowList(V, { tab: 'approved' })).rows.length === 1 && (await ACT.flowList(V, { tab: 'waiting' })).rows.length === 0, 'the verifier: it moved to his Approved');
  r = await ACT.flowDecide(A, { id: fid, ok: true }); const rv = ((await db('GET', 'hr_punch_reviews?select=decision,by&punch_id=eq.' + pr.id)) || [])[0];
  ok(r.flow.status === 'approved' && rv && rv.decision === 'accepted', 'approved by the last step → the punch counts');
  e = await no(ACT.flowDecide(A, { id: fid, ok: true })); ok(e && e.code === 'decided', 'not decided twice');
  // a reject: the punch does not count
  await ACT.empSave(SU, { name: 'Rig second', category: 'staff', mobile: mob(), dob: '1990-01-01', email: m('second') }); const S2 = self('second');
  const ph2 = await put(S2, 'photo', 'jpg', 'image/jpeg');
  r = await punch(S2, 'in', 17.05, { reason: 'Took delivery at the supplier yard this morning.', photos: [{ path: ph2 }] }); ok(/HR office/.test(r.waits), 'nobody set for him: it waits for the HR office (' + r.waits + ')');
  const f2 = (await ACT.myFlows(S2)).rows[0]; r = await ACT.flowList(SU, { tab: 'waiting', all: 1 }); ok(r.rows.some(x => x.id === f2.id), 'the HR office sees every waiting one of the site');
  r = await ACT.flowDecide(SU, { id: f2.id, ok: false, note: 'Not a genuine reason' }); const p2 = ((await db('GET', 'hr_flows?select=punch_id&id=eq.' + f2.id)) || [])[0], rv2 = ((await db('GET', 'hr_punch_reviews?select=decision,note&punch_id=eq.' + p2.punch_id)) || [])[0];
  ok(r.flow.status === 'rejected' && rv2.decision === 'refused' && (await ACT.myFlows(S2)).rows[0].note === 'Not a genuine reason', 'rejected with the reason → the punch does not count; he sees why');
  console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
