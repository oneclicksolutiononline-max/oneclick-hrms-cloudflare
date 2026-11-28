// RIG ONLY – (20-11-2026) Rule Book → "Site HR access" in a browser against the local viewers (never the live site): the Super Admin on
// :3062 sees every thing with a switch for the HR Admin and the HR User; an HR User of the same site on :3065 (a second viewer started
// as "user") sees "+ Add employee" until the Super Admin takes "Add an employee" from the HR User – then it is gone; given back at the end.
//   timeout 240 node test/rig/site_access_page.js [folder for pictures]
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(), errs = []; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } }, shots = process.argv[2] || '';
  const P = require('../../lib/powers'), sup = await b.newPage({ viewport: { width: 1440, height: 950 } }); sup.on('pageerror', e => errs.push(e.message));
  await sup.goto('http://localhost:3062/#page=rpowers'); await sup.waitForSelector('#p_mus .acc .acc-r:not(.acc-h)', { timeout: 20000 }); await sup.waitForTimeout(500);
  ok(await sup.locator('#p_mus .acc .acc-r:not(.acc-h)').count() === P.THINGS.length, 'a row for every thing (' + P.THINGS.length + ')');
  ok(await sup.locator('#p_mus .acc input[role=switch]').count() === P.THINGS.length * 2 && await sup.locator('#p_mus .acc input[role=switch]:disabled').count() === 0, 'two switches a row; the Super Admin can change them');
  ok(/Site HR access/.test(await sup.locator('#p_booknav').innerText()), 'the Rule Book\'s part is named "Site HR access"');
  ok(/Only the HO HR and the Super Admin/.test(await sup.locator('#p_mus .acc-ho').innerText()), 'what only the HO HR and the Super Admin do is shown');
  const userSw = sup.locator('#p_mus .acc-r', { hasText: 'Add an employee' }).locator('input[role=switch]').nth(1);
  ok(await userSw.isChecked(), 'the HR User may add an employee (as before)'); if (shots) await sup.screenshot({ path: shots + '/ACC_page.png', fullPage: true });
  // an HR User of this site (the second viewer)
  const usr = await b.newPage({ viewport: { width: 1440, height: 950 } }); usr.on('pageerror', e => errs.push(e.message));
  await usr.goto('http://localhost:3065/#page=employees'); await usr.waitForSelector('#b_add', { state: 'attached', timeout: 20000 }); await usr.waitForTimeout(1200);
  ok(await usr.locator('#b_add').isVisible(), 'the HR User sees "+ Add employee"');
  await userSw.click(); await sup.waitForTimeout(1500); ok(!(await sup.locator('#p_mus .acc-r', { hasText: 'Add an employee' }).locator('input[role=switch]').nth(1).isChecked()), 'taken from the HR User (saved)');
  await usr.reload(); await usr.waitForSelector('#b_add', { state: 'attached', timeout: 20000 }); await usr.waitForTimeout(1200);
  ok(!(await usr.locator('#b_add').isVisible()), 'the HR User does not see "+ Add employee" any more');
  const refused = await usr.evaluate(async () => { try { await window.HRAPI('api/hr', { action: 'empSave', name: 'Nobody Added', category: 'labour' }); return 'saved'; } catch (e) { return e.message; } });
  ok(/has not given the HR User this power on this site \(Add an employee\)/.test(refused), 'and the server refuses it: ' + refused);
  await sup.locator('#p_mus .acc-r', { hasText: 'Add an employee' }).locator('input[role=switch]').nth(1).click(); await sup.waitForTimeout(1500);
  ok(await sup.locator('#p_mus .acc-r', { hasText: 'Add an employee' }).locator('input[role=switch]').nth(1).isChecked(), 'given back');
  // a phone
  const ph = await b.newPage({ viewport: { width: 390, height: 820 } }); ph.on('pageerror', e => errs.push(e.message)); await ph.goto('http://localhost:3062/#page=rpowers'); await ph.waitForSelector('#p_mus .acc .acc-r', { timeout: 20000 }); await ph.waitForTimeout(500);
  ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'a phone: no side scroll'); if (shots) await ph.screenshot({ path: shots + '/ACC_phone.png' });
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
