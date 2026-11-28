// RIG ONLY – (21-11-2026, step 21) "Our team" and "Transfers" in a browser against the local viewer on :3062 (a made-up Super Admin of
// the rig's test site; never live). Made-up people.     timeout 300 node test/rig/transfer_team_page.js [folder for pictures]
process.env.SUPABASE_URL = 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), { ACT } = require('../../api/hr'), { db } = require('../../lib/db');
(async () => {
  const errs = []; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); }, shots = process.argv[2] || '';
  const SITE = 'DEMOBKTX2', tag = Date.now().toString(36).toUpperCase().slice(-5), OTHER = 'TX' + tag, m = k => (k + '.' + tag + '@rig.test').toLowerCase(), mob = () => '9' + String(Date.now() + Math.floor(Math.random() * 1e6)).slice(-9);
  const sup = site => ({ site: site, email: 'super@rig.test', name: 'Rig super', role: 'super', info: { sites: [{ code: SITE, name: 'HEAD OFFICE', role: 'super' }, { code: OTHER, name: OTHER, role: 'super' }] } });
  const today = require('../../lib/rules').today();
  await ACT.empSave(sup(SITE), { name: 'Team here ' + tag, category: 'staff', mobile: mob(), email: m('here'), dob: (today.slice(0, 4) - 28) + today.slice(4) });
  await ACT.empSave(sup(OTHER), { name: 'Team coming ' + tag, category: 'operator', mobile: mob(), email: m('coming'), dob: '1988-02-02' });
  await ACT.placeSave(sup(OTHER), { name: 'Other camp ' + tag, kind: 'office', lat: 14.1, lng: 74.2, radius_m: 100, valid_from: '2026-01-01' });
  const E = async k => ((await db('GET', 'hr_employees?select=id,site&email=eq.' + encodeURIComponent(m(k)))) || [])[0];
  await ACT.transferSend(sup(OTHER), { id: (await E('coming')).id, to_site: SITE, mode: 'permanent', reason: 'Paver work at the head office site' });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 950 } }); p.on('pageerror', e => errs.push(e.message));
  try {
    await p.goto('http://localhost:3062/#page=team'); await p.waitForSelector('#tm_people .tm-card', { timeout: 25000 });
    ok(await p.locator('#tabs [data-page=team]').count() === 1 && await p.locator('#tabs [data-page=transfers]').count() === 1, 'the menu has "Our team" and "Transfers"');
    ok(await p.locator('.tm-sites .tm-s').count() >= 2, 'the sites with their counts'); const bd = (await p.locator('#tm_bdays').innerText()).replace(/\s+/g, ' '); ok(/Team here/.test(bd) && /Today/.test(bd), 'today\'s birthday is shown');
    await p.fill('#tm_q', 'Team coming ' + tag); await p.waitForFunction(t => document.querySelectorAll('#tm_people .tm-card').length === 1 && document.querySelector('#tm_people').innerText.indexOf(t) > -1, 'Team coming ' + tag, { timeout: 15000 });
    const card = (await p.locator('#tm_people .tm-card').innerText()).replace(/\s+/g, ' '); ok(card.indexOf(OTHER) > -1 && /9\d{9}/.test(card) && card.indexOf(m('coming')) > -1 && /Birthday 2 Feb · \d+ years/.test(card) && !/1988/.test(card), 'a person of ANOTHER site: site, mobile, e-mail, birthday and age – no year: ' + card);
    if (shots) { await p.fill('#tm_q', tag); await p.waitForTimeout(900); await p.screenshot({ path: shots + '/TEAM.png' }); }
    // TRANSFERS: he is coming here
    await p.goto('http://localhost:3062/#page=transfers'); await p.waitForSelector('#tr_list .fl-tbl', { timeout: 25000 });
    const row = p.locator('#tr_list tr', { hasText: 'Team coming ' + tag }); ok(await row.count() === 1 && /Waiting/.test(await row.innerText()) && /may punch at any site/.test(await row.innerText()), 'Coming here: he waits to be accepted; on his way');
    if (shots) await p.screenshot({ path: shots + '/TRANSFER_list.png' });
    await row.locator('button', { hasText: 'Open' }).click(); await p.waitForSelector('#tr_accept', { timeout: 15000 });
    const sh = (await p.locator('.fl-sheet').innerText()).replace(/\s+/g, ' '); ok(/Papers \(0\)/.test(sh) && /Paver work/.test(sh) && /Where may he punch/.test(sh) && /HO HR is told/.test(sh), 'the sheet: his record, papers, the reason, what to set');
    if (shots) await p.screenshot({ path: shots + '/TRANSFER_accept.png' });
    await p.fill('#tr_rep', 'Team here ' + tag); await p.waitForSelector('#tr_accept .fl-found .fl-p', { timeout: 10000 }); await p.locator('#tr_accept .fl-found .fl-p').first().click();
    await p.click('#tr_yes'); await p.waitForSelector('.fl-sheet', { state: 'detached', timeout: 15000 }); await p.waitForSelector('#toast:not([hidden])'); ok(/Accepted/.test(await p.locator('#toast').innerText()), 'accepted');
    const now = await E('coming'); ok(now.site === SITE, 'he is this site\'s employee now');
    // send one from here
    await p.waitForSelector('#tr_new', { timeout: 15000 }); await p.click('#tr_new'); await p.waitForSelector('#tr_who'); await p.fill('#tr_who', 'Team here ' + tag); await p.waitForSelector('.fl-sheet .fl-found .fl-p', { timeout: 10000 }); await p.locator('.fl-sheet .fl-found .fl-p').first().click();
    await p.selectOption('#tr_to', OTHER); await p.selectOption('#tr_mode', 'days'); await p.waitForSelector('#tr_today'); await p.fill('#tr_today', require('../../lib/day').addDays(today, 4)); await p.fill('#tr_reason', 'Survey work for four days');
    if (shots) await p.screenshot({ path: shots + '/TRANSFER_send.png' });
    await p.click('#tr_send'); await p.waitForSelector('.fl-sheet', { state: 'detached', timeout: 15000 }); await p.waitForSelector('#tr_list .fl-tbl', { timeout: 15000 });
    const out = (await p.locator('#tr_list tr', { hasText: 'Team here ' + tag }).innerText()).replace(/\s+/g, ' '); ok(/Up to/.test(out) && /Waiting/.test(out) && out.indexOf(SITE + ' → ' + OTHER) > -1, 'sent from here for some days: ' + out.slice(0, 160));
    await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(400); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'a phone: no side scroll');
    ok(errs.length === 0, 'no page error: ' + errs.join(' | '));
  } finally { await b.close(); }
  console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED', e && e.stack || e); process.exit(1); });
