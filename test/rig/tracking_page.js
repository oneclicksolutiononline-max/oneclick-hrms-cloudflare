// RIG ONLY – (20-11-2026, step 20) Location tracking in a browser against the local viewer on :3062 (the Super Admin of DEMOBKTX2;
// never the live site). A made-up person is put on the rig site, marks IN through the real action, his phone sends three places;
// then: Live (the counts, his row, his tag on the map), A person's day (the route, the parts, the Excel), Settings (on by itself, off for
// dates with the reason, on again), a phone (no side scroll). The map pictures of OpenStreetMap do not load on this computer – the tags
// and the route do. Made-up people only; what it made stays on the rig (the rig's own test site).
//   timeout 300 node test/rig/tracking_page.js [folder for pictures]
process.env.SUPABASE_URL = 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), crypto = require('crypto'), { ACT } = require('../../api/hr');
(async () => {
  const errs = []; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } }, shots = process.argv[2] || '';
  const SITE = 'DEMOBKTX2', tag = 'TK' + Date.now().toString(36).toUpperCase().slice(-5), sup = { site: SITE, email: 'super@rig.test', name: 'Rig super', role: 'super', info: { sites: [{ code: SITE, name: 'HEAD OFFICE' }] } };
  const mail = ('track.' + tag + '@rig.test').toLowerCase(), HQ = { lat: 18.5204 + Math.random() / 100, lng: 73.8567 }, me = { site: SITE, email: mail, name: 'Rig self', role: 'self', info: { sites: [] } };
  // a work place, a person, his IN, three places from his phone
  await ACT.placeSave(sup, { name: 'Track office ' + tag, kind: 'office', lat: HQ.lat, lng: HQ.lng, radius_m: 150, valid_from: '2026-01-01' });
  const E = await ACT.empSave(sup, { name: 'Track ' + tag, category: 'driver', mobile: '9' + String(Date.now()).slice(-9), email: mail, dob: '1990-05-05' });
  const cid = crypto.randomBytes(12).toString('hex'), up = await ACT.selfieUrl(me, { client_id: cid });
  await fetch(up.url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]) });
  const IN = await ACT.punch(me, { client_id: cid, kind: 'in', lat: HQ.lat, lng: HQ.lng, accuracy_m: 12, device: { id: 'rig-phone-' + tag, model: 'Rig Phone', os: 'Android 15' } });
  const s0 = Math.floor(Date.parse(IN.punch.at || new Date().toISOString()) / 1000), pt = (k, dLat, sp) => ({ seq: s0 + k, t: new Date((s0 + k) * 1000).toISOString(), lat: HQ.lat + dLat, lng: HQ.lng + dLat, acc: 8, speed: sp });
  const sent = await ACT.trackSend(me, { points: [pt(2, 0, 0), pt(10, 0.004, 4), pt(20, 0.02, 0)] }); ok(sent.kept === 3, 'his phone\'s three places kept (' + sent.kept + ')');
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 950 } }); p.on('pageerror', e => errs.push(e.message));
  try {
    // LIVE
    await p.goto('http://localhost:3062/#page=tracking'); await p.waitForSelector('#p_track .rb-tabs', { timeout: 20000 }); await p.waitForSelector('#p_track .st-w', { timeout: 20000 }); await p.waitForTimeout(600);
    ok(await p.locator('#tabs [data-page=tracking]').count() === 1, 'the menu has "Location tracking"');
    ok(/Location tracking/.test(await p.locator('#p_title').innerText()), 'the page\'s head');
    const row = p.locator('#p_track .st-w', { hasText: 'Track ' + tag }); ok(await row.count() === 1, 'he is on duty in the list'); ok(/Outside|Moving|At work place/.test(await row.innerText()), 'with how he stands: ' + (await row.innerText()).replace(/\n/g, ' | '));
    ok(await p.locator('#p_track .dk-c').count() === 4, 'the four counts'); ok(await p.locator('#p_track .tk-pin').count() >= 1, 'a tag on the map');
    if (shots) await p.screenshot({ path: shots + '/TRACK_live.png' });
    // A PERSON'S DAY – opened from his row
    await row.click(); await p.waitForSelector('#p_track .tk-sum', { timeout: 20000 }); await p.waitForTimeout(600);
    const side = await p.locator('#p_track .tk-row .dz-card').innerText(); ok(/Track /.test(side) && /Distance/.test(side) && /km/.test(side), 'his day: the summary');
    ok(await p.locator('#p_track path.leaflet-interactive').count() >= 1, 'his route is drawn'); ok(await p.locator('#p_track .tk-row .dz-card .st-w').count() >= 1, 'the parts of his day');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('text=Download the day (Excel)')]); ok(/^Route_.*\.csv$/.test(dl.suggestedFilename()), 'the day downloads: ' + dl.suggestedFilename());
    if (shots) await p.screenshot({ path: shots + '/TRACK_day.png' });
    // SETTINGS – on by itself; off for dates with the reason; on again
    await p.click('#p_track .rb-tabs button:has-text("Settings")'); await p.waitForSelector('#p_track table tbody tr', { timeout: 20000 });
    await p.fill('#p_track input[type=search]', tag); await p.waitForTimeout(300); const tr = p.locator('#p_track tbody tr', { hasText: 'Track ' + tag });
    ok(await tr.locator('input[role=switch]').isChecked(), 'ON by itself');
    await tr.locator('button:has-text("+ dates")').click(); await p.waitForSelector('.tk-dlg .sheet', { timeout: 5000 });
    await p.click('.tk-dlg button:has-text("Turn off for these dates")'); await p.waitForTimeout(800); ok(/Reason/.test(await p.locator('.tk-dlg .err').innerText()), 'no reason: refused, said so');
    await p.fill('.tk-dlg input[type=text]', 'Leave ' + tag); await p.click('.tk-dlg button:has-text("Turn off for these dates")'); await p.waitForSelector('.tk-dlg', { state: 'detached', timeout: 10000 }); await p.waitForTimeout(800);
    await p.fill('#p_track input[type=search]', tag); await p.waitForTimeout(300);
    ok(/one day/.test(await p.locator('#p_track tbody tr', { hasText: 'Track ' + tag }).innerText()), 'off for today only (one day) is shown');
    if (shots) await p.screenshot({ path: shots + '/TRACK_settings.png' });
    const st = await ACT.myTrack(me); ok(st.on === false && st.off_today === true, 'his phone is told: not today');
    await p.locator('#p_track tbody tr', { hasText: 'Track ' + tag }).locator('button[aria-label="Take these dates away"]').click(); await p.waitForTimeout(1200);
    ok((await ACT.myTrack(me)).on === true, 'those dates taken away: on again');
    // a phone
    const ph = await b.newPage({ viewport: { width: 390, height: 820 } }); ph.on('pageerror', e => errs.push(e.message)); await ph.goto('http://localhost:3062/#page=tracking'); await ph.waitForSelector('#p_track .st-w', { timeout: 20000 }); await ph.waitForTimeout(600);
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'a phone: no side scroll'); if (shots) await ph.screenshot({ path: shots + '/TRACK_phone.png', fullPage: true });
  } finally {
    // his duty ends (OUT) so that the rig's Live does not keep him for ever
    try { const c2 = crypto.randomBytes(12).toString('hex'), u2 = await ACT.selfieUrl(me, { client_id: c2 }); await fetch(u2.url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) }); await ACT.punch(me, { client_id: c2, kind: 'out', lat: HQ.lat, lng: HQ.lng, accuracy_m: 12, device: { id: 'rig-phone-' + tag, model: 'Rig Phone', os: 'Android 15' } }); } catch (e) { console.log('(his OUT: ' + e.message + ')'); }
    await b.close();
  }
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
