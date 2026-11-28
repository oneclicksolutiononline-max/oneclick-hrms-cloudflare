// RIG ONLY – (21-11-2026, step 21) "Outside punches" and "Who verifies / approves" in a browser against the local viewer on :3062
// (a made-up Super Admin of the rig's test site; never the live site). A made-up person punches OUT from outside through the real
// action; then the page: the menu, Waiting, the sheet (how far, reason, voice, photos, the steps), Verify → Approve, Rejected with a
// reason, and the steps of a person set and saved.     timeout 300 node test/rig/outside_punch_page.js [folder for pictures]
process.env.SUPABASE_URL = 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), crypto = require('crypto'), { ACT } = require('../../api/hr'), { db } = require('../../lib/db');
(async () => {
  const errs = []; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); }, shots = process.argv[2] || '';
  const SITE = 'DEMOBKTX2', tag = 'OX' + Date.now().toString(36).toUpperCase().slice(-5), m = k => (k + '.' + tag + '@rig.test').toLowerCase();
  const sup = { site: SITE, email: 'super@rig.test', name: 'Rig super', role: 'super', info: { sites: [{ code: SITE, name: 'HEAD OFFICE', role: 'super' }] } }, self = k => ({ site: SITE, email: m(k), name: k, role: 'self', info: { sites: [] } });
  const HQ = { lat: 16.2 + Math.random() / 50, lng: 74.1 }, mob = () => '9' + String(Date.now() + Math.floor(Math.random() * 1e6)).slice(-9), JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
  await ACT.placeSave(sup, { name: 'Camp ' + tag, kind: 'office', lat: HQ.lat, lng: HQ.lng, radius_m: 120, valid_from: '2026-01-01' });
  for (const k of ['worker', 'boss', 'second']) await ACT.empSave(sup, { name: 'Out ' + k + ' ' + tag, category: 'staff', mobile: mob(), email: m(k), dob: '1990-05-05' });
  const E = async k => ((await db('GET', 'hr_employees?select=id&email=eq.' + encodeURIComponent(m(k)))) || [])[0];
  const put = async (u, type, body) => { const r = await fetch(u, { method: 'PUT', headers: { 'Content-Type': type, 'x-upsert': 'false' }, body: body }); if (!r.ok) throw new Error('upload ' + r.status); };
  const out = async (k, reason) => { const S = self(k), ph = await ACT.proofUrl(S, { kind: 'photo' }), vo = await ACT.proofUrl(S, { kind: 'voice', ext: 'm4a' }); await put(ph.url, 'image/jpeg', JPG); await put(vo.url, 'audio/mp4', Buffer.from('rig'));
    const cid = crypto.randomBytes(12).toString('hex'), up = await ACT.selfieUrl(S, { client_id: cid }); await put(up.url, 'image/jpeg', JPG);
    return ACT.punch(S, { client_id: cid, kind: 'in', lat: HQ.lat + 0.02, lng: HQ.lng, accuracy_m: 12, device: { id: 'rig-phone-' + k + tag, model: 'Rig Phone', os: 'Android 15' }, outside: { reason: reason, voice: vo.path, photos: [{ path: ph.path, at: new Date().toISOString(), lat: HQ.lat + 0.02, lng: HQ.lng }] } }); };
  await ACT.apprSet(sup, { id: (await E('worker')).id, verify: [(await E('boss')).id], approve: [] });
  await out('worker', 'Material truck broke down at Km 61, I stayed with it till the crane came.'); await out('second', 'Took delivery at the supplier yard before coming to the camp.');
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 950 } }); p.on('pageerror', e => errs.push(e.message));
  try {
    await p.goto('http://localhost:3062/#page=outside'); await p.waitForSelector('#p_flow .rb-tabs', { timeout: 20000 });
    ok(await p.locator('#tabs [data-page=outside]').count() === 1, 'the menu has "Outside punches"'); ok(/Outside punches/.test(await p.locator('#p_title').innerText()), 'the page\'s head');
    await p.waitForSelector('#fl_all', { timeout: 15000 }); await p.check('#fl_all'); await p.waitForSelector('#fl_list .fl-tbl', { timeout: 15000 });
    const row = p.locator('#fl_list tr', { hasText: 'Out worker ' + tag }); ok(await row.count() === 1, 'the waiting punch of the person is in the list');
    const txt = (await row.innerText()).replace(/\s+/g, ' '); ok(/IN ·/.test(txt) && /km away/.test(txt) && /truck broke down/.test(txt) && /Voice · 1 photo/.test(txt) && /Step 1 of 1/.test(txt) && /Verify: Out boss/.test(txt), 'its row: ' + txt.slice(0, 200));
    if (shots) await p.screenshot({ path: shots + '/OUT_list.png' });
    await row.locator('button', { hasText: 'Open' }).click(); await p.waitForSelector('.fl-sheet', { timeout: 15000 });
    const sh = (await p.locator('.fl-sheet').innerText()).replace(/\s+/g, ' ');
    ok(/PUNCH IN from outside/.test(sh) && /Nearest work place: Camp/.test(sh) && /km away/.test(sh) && /Open the place on the map/.test(sh), 'the sheet says where he was and how far the nearest place is');
    ok(await p.locator('.fl-sheet audio').count() === 1 && await p.locator('.fl-photos img').count() === 2, 'the voice and the photos (proof + his punch photo)');
    ok(/Step 1 Verify – Out boss .* waiting/.test(sh), 'step by step: ' + (sh.match(/Step 1.*?waiting/) || [''])[0]);
    if (shots) await p.screenshot({ path: shots + '/OUT_sheet.png' });
    await p.click('#fl_no'); await p.waitForSelector('.fl-sheet .err:not([hidden])', { timeout: 10000 }); ok(/reason/i.test(await p.locator('.fl-sheet .err').innerText()), 'a reject without the reason is refused');
    await p.click('#fl_yes'); await p.waitForSelector('.fl-sheet', { state: 'detached', timeout: 15000 }); await p.waitForSelector('#toast:not([hidden])'); ok(/Approved – the punch counts/.test(await p.locator('#toast').innerText()), 'the Super Admin decides the step: approved');
    await p.waitForSelector('#fl_list', { timeout: 15000 }); await p.waitForTimeout(700); ok(await p.locator('#fl_list tr', { hasText: 'Out worker ' + tag }).count() === 0, 'it left Waiting');
    // the second one: rejected with the reason
    await p.locator('#fl_list tr', { hasText: 'Out second ' + tag }).locator('button', { hasText: 'Open' }).click(); await p.waitForSelector('.fl-sheet'); await p.fill('#fl_note', 'Not a genuine reason'); await p.click('#fl_no'); await p.waitForSelector('.fl-sheet', { state: 'detached', timeout: 15000 });
    await p.click('#fl_tab_rejected'); await p.waitForSelector('#fl_all'); await p.check('#fl_all'); await p.waitForSelector('#fl_list .fl-tbl'); const rj = (await p.locator('#fl_list tr', { hasText: 'Out second ' + tag }).innerText()).replace(/\s+/g, ' '); ok(/Rejected/.test(rj) && /Not a genuine reason/.test(rj), 'Rejected shows it with the reason');
    // who verifies / approves
    await p.locator('#p_flow .rb-tabs button', { hasText: 'Who verifies / approves' }).first().click(); await p.waitForSelector('#fl_steps h3'); ok(/The site's own steps/.test(await p.locator('#fl_steps h3').innerText()), 'first the site\'s own steps');
    await p.fill('#fl_who', 'Out worker ' + tag); await p.waitForSelector('.fl-found .fl-p', { timeout: 10000 }); await p.locator('.fl-found .fl-p').first().click(); await p.waitForSelector('#fl_steps .fl-tag');
    ok(/1\. Out boss/.test(await p.locator('#fl_steps').innerText()), 'the person\'s own steps as set: Out boss verifies');
    await p.fill('#fl_add_approve', 'Out second ' + tag); await p.waitForSelector('#fl_steps .fl-found .fl-p', { timeout: 10000 }); await p.locator('#fl_steps .fl-found .fl-p').first().click(); await p.waitForSelector('#fl_save:not([disabled])');
    if (shots) await p.screenshot({ path: shots + '/OUT_steps.png' });
    await p.click('#fl_save'); await p.waitForSelector('#toast:not([hidden])'); await p.waitForTimeout(700);
    const got = await ACT.apprGet(sup, { id: (await E('worker')).id }); ok(got.own.verify.length === 1 && got.own.approve.length === 1 && /Out second/.test(got.own.approve[0].name), 'saved: verify Out boss, then approve Out second');
    await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(400); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'a phone: no side scroll');
    ok(errs.length === 0, 'no page error: ' + errs.join(' | '));
  } finally { await b.close(); }
  console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED', e && e.stack || e); process.exit(1); });
