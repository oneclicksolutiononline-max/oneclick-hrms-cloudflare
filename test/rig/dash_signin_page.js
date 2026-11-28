// RIG ONLY – the dashboard's "Signed in" and "Not signed in yet" (20-11-2026, his picture "option B") in a browser against the local
// viewer on :3062 (never the live site). Nothing is saved by this test.        timeout 240 node test/rig/dash_signin_page.js [folder for pictures]
// 1. as the rig is: the two lists are what attDash says. 2. a made-up day (the answer of attDash changed in the browser only): a shift
// that begins later, "Absent", leave and off left out, the categories, "See all", a phone.
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(), errs = []; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } }, shots = process.argv[2] || '';
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } }); p.on('pageerror', e => errs.push(e.message));
  const card = (pg, t) => pg.locator('#p_dash .dz-card', { has: pg.locator('h3', { hasText: t }) });
  // 1. the rig as it is
  await p.goto('http://localhost:3062/#page=dashboard'); await p.waitForSelector('#p_dash .dk-r.s .dz-card', { timeout: 20000 }); await p.waitForTimeout(600);
  const d = await p.evaluate(() => window.HRAPI('api/hr', { action: 'attDash' }));
  const inn = d.who.filter(w => ['on', 'out', 'check'].includes(w.state)), not = d.who.filter(w => w.state === 'none' && w.mark !== 'leave'), due = not.filter(w => !(w.shift_at && w.shift_at > d.now));
  ok(await p.locator('#p_dash h3', { hasText: 'Who is in now' }).count() === 0, 'no "Who is in now" card any more');
  ok(await card(p, 'Signed in · ' + inn.length).count() === 1, 'Signed in · ' + inn.length);
  ok(await card(p, 'Not signed in yet · ' + due.length).count() === 1, 'Not signed in yet · ' + due.length);
  ok(await p.locator('#p_dash .dk-r.s > .dz-card').count() === 2, 'the two lists side by side under the red card');
  ok(await p.locator('#p_dash .dk-r.b.b2 > .dz-card').count() === 2, 'This week and Coming up below them');
  // 2. a made-up day
  const fake = r => { const w = r.who; w.forEach(x => { x.punch = ''; x.place = ''; x.mark = ''; x.late_min = 0; x.in = ''; x.out = ''; x.state = 'none'; x.shift_at = '09:00'; });
    [0, 1, 2, 3, 4, 5, 6, 7].forEach((i, k) => { w[i].state = 'on'; w[i].in = '08:4' + k; w[i].place = 'Main road Km 12'; });
    w[8].state = 'out'; w[8].in = '07:10'; w[8].out = '09:40'; w[9].state = 'check'; w[9].in = '08:59';
    w[10].mark = 'leave'; w[11].state = 'off'; w[12].mark = 'absent'; w[13].shift_at = '20:00'; w[14].shift_at = ''; r.now = '10:18'; return r; };
  await p.route('**/api/hr', async route => { const x = JSON.parse(route.request().postData() || '{}'); if (x.action !== 'attDash') return route.continue(); const res = await route.fetch(); route.fulfill({ contentType: 'application/json', body: JSON.stringify(fake(await res.json())) }); });
  await p.reload(); await p.waitForSelector('#p_dash .dk-r.s .dz-card', { timeout: 20000 }); await p.waitForTimeout(600);
  const f = await p.evaluate(() => window.HRAPI('api/hr', { action: 'attDash' })), total = f.who.length, w13 = f.who[13], w12 = f.who[12], w10 = f.who[10], w11 = f.who[11];
  ok(await card(p, 'Signed in · 10').count() === 1, 'signed in: 8 at work + 1 out + 1 to be checked');
  const dueN = total - 10 - 2 - 1;      // everybody − signed in − leave and off − the one whose shift begins later
  const nc = card(p, 'Not signed in yet · ' + dueN); ok(await nc.count() === 1, 'Not signed in yet · ' + dueN + ' (leave, off and a later shift not counted)');
  await nc.locator('.dz-link').click(); await p.waitForTimeout(400); const txt = await nc.innerText();
  ok(txt.includes(w12.name) && /Absent/.test(txt), 'the one the muster counts absent is in the list as "Absent"');
  ok(txt.includes(w13.name) && txt.includes('Shift at 20:00') && txt.indexOf(w13.name) > txt.lastIndexOf('Not signed in'), 'a shift at 20:00: at the end, grey "Shift at 20:00"');
  const codes = await nc.locator('.st-wn small').allInnerTexts(), has = c => codes.some(t => t.split(' · ')[0] === c);
  ok(!has(w10.code) && !has(w11.code) && has(w12.code) && has(w13.code), 'leave and off are not in it');
  ok(txt.includes(f.who[14].name), 'a person without a shift counts as begun');
  if (shots) await p.screenshot({ path: shots + '/DASH_signin.png', fullPage: true });
  const cat = f.who[20].category, of = f.who.filter((x, i) => i >= 15 && x.category === cat).length + [12, 13, 14].filter(i => f.who[i].category === cat).length;
  await nc.locator('.st-ntabs button', { hasText: { staff: 'Staff', operator: 'Operator', driver: 'Driver', labour: 'Labour' }[cat] }).click(); await p.waitForTimeout(300);
  const nc2 = card(p, 'Not signed in yet'); ok(await nc2.locator('.st-w').count() === of && (await nc2.locator('.st-ntabs button.on').innerText()).length > 0, 'a category: only its people (' + of + ')');
  // a phone
  const ph = await b.newPage({ viewport: { width: 390, height: 820 } }); ph.on('pageerror', e => errs.push(e.message)); await ph.route('**/api/hr', async route => { const x = JSON.parse(route.request().postData() || '{}'); if (x.action !== 'attDash') return route.continue(); const res = await route.fetch(); route.fulfill({ contentType: 'application/json', body: JSON.stringify(fake(await res.json())) }); });
  await ph.goto('http://localhost:3062/#page=dashboard'); await ph.waitForSelector('#p_dash .dk-r.s .dz-card', { timeout: 20000 }); await ph.waitForTimeout(600);
  ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'a phone: no side scroll');
  const bx = await ph.evaluate(() => [...document.querySelectorAll('#p_dash .dk-r.s > .dz-card')].map(c => Math.round(c.getBoundingClientRect().left)));
  ok(bx.length === 2 && bx[0] === bx[1], 'a phone: one list under the other');
  if (shots) { await ph.locator('#p_dash .dk-r.s').screenshot({ path: shots + '/DASH_signin_phone.png' }); }
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
