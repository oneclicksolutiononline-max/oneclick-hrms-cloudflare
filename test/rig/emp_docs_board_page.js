// RIG ONLY – (21-11-2026) the page "Employee documents" – in a browser against a local HR server on :3069 and the local test database
// (never live): every employee with his papers as marks, the counts that choose, the search (also by a paper's number), a line opens his
// page on "Documents".     timeout 300 node test/rig/emp_docs_board_page.js     (made-up people only; SHOTS=<folder> keeps the pictures)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), crypto = require('crypto'), os = require('os'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { db } = require('../../lib/db');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr');
  const tag = 'EB' + Date.now().toString(36).toUpperCase().slice(-5), site = tag, sites = [{ code: site, name: 'Rig board ' + tag, role: 'super' }], shots = process.env.SHOTS || '';
  const SU = { site: site, email: 'super.' + tag.toLowerCase() + '@rig.test', name: 'Rig super', role: 'super', info: { sites: sites }, origin: 'http://localhost:3069' };
  for (const [name, cat] of [['Board Alpha', 'staff'], ['Board Bravo', 'driver'], ['Board Charlie', 'labour']]) await ACT.empSave(SU, { name: name, category: cat, mobile: '9' + String(Date.now()).slice(-9), dob: '1991-01-01' });
  const srv = spawn(process.execPath, ['dev.js'], { cwd: path.join(__dirname, '..', '..'), env: Object.assign({}, process.env, { PORT: '3069' }), stdio: 'ignore' });
  const t = crypto.randomBytes(32).toString('base64url');
  await db('POST', 'hr_sessions', [{ id_hash: crypto.createHash('sha256').update(t).digest('hex'), site: site, email: SU.email, name: 'Rig super', role: 'super', expires_at: new Date(Date.now() + 900000).toISOString(), info: { sites: sites, siteName: 'Rig board ' + tag, mods: [] } }], 'return=minimal');
  const b = await chromium.launch(), errs = [], f = path.join(os.tmpdir(), 'rcl-hr-' + tag + '.pdf'); fs.writeFileSync(f, '%PDF-1.4 rig paper\n%%EOF');
  try {
    await new Promise(r => setTimeout(r, 1200));
    const c = await b.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true }); await c.addCookies([{ name: 'rcl_hr', value: t, domain: 'localhost', path: '/' }]); const o = await c.newPage(); o.on('pageerror', e => errs.push(e.message));
    await o.goto('http://localhost:3069/#page=empdocs'); await o.waitForSelector('#p_15 .ed-tiles', { timeout: 20000 });
    ok(/Employee documents/.test(await o.locator('#p_title').innerText()) && await o.locator('#tabs, #side').first().locator('text=Employee documents').count() > 0, 'the page, and its line in the menu');
    const tiles = (await o.locator('#p_15 .ed-tile').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')); ok(/^3 Employees/.test(tiles[0]) && /^0 All papers complete/.test(tiles[1]) && /^3 Something missing/.test(tiles[2]) && tiles.length === 4, 'the counts: ' + tiles.join(' | '));
    ok(await o.locator('#p_15 tbody tr').count() === 3 && await o.locator('#p_15 thead th.ed-k').count() >= 8, 'three employees, a column a kind of paper');
    const lic = async name => { const heads = await o.locator('#p_15 thead th').allInnerTexts(), i = heads.findIndex(h => /Driving licence/i.test(h)); return (await o.locator('#p_15 tbody tr', { hasText: name }).locator('td').nth(i).locator('i').getAttribute('class')) || ''; };
    ok(/miss/.test(await lic('Board Bravo')) && /na/.test(await lic('Board Alpha')), 'a driving licence: missing for the driver, not needed for the staff person');
    // a line opens his page on Documents; a paper attached there is on the board after Refresh
    await o.locator('#p_15 tbody tr', { hasText: 'Board Alpha' }).click(); await o.waitForSelector('#d_pbody .sheet.inl #o_kind option', { state: 'attached', timeout: 20000 });
    ok(/Board Alpha/.test(await o.locator('#d_title').innerText()) && /on/.test(await o.locator('#d_tabs button:has-text("Documents")').getAttribute('class')), 'a line opens his page on "Documents"');
    await o.selectOption('#o_kind', 'pan'); await o.fill('#o_number', 'RIGPN' + tag + 'X'); await o.setInputFiles('#o_file', f); await o.click('#o_add'); await o.waitForSelector('#o_rows li', { timeout: 15000 });
    await o.click('#d_crumb, [data-close="dlg_emp"]', { timeout: 5000 }).catch(() => o.keyboard.press('Escape')); await o.waitForTimeout(400); if (!(await o.locator('#dlg_emp').isHidden())) await o.evaluate(() => { document.getElementById('dlg_emp').hidden = true; });
    await o.click('#p_tools button:has-text("Refresh")'); await o.waitForTimeout(1500);
    const heads = await o.locator('#p_15 thead th').allInnerTexts(), pi = heads.findIndex(h => /PAN/i.test(h)); ok(/\bok\b/.test(await o.locator('#p_15 tbody tr', { hasText: 'Board Alpha' }).locator('td').nth(pi).locator('i').getAttribute('class')), '(21-11-2026) his PAN card: attached = there (nothing waits to be verified)');
    ok(await o.locator('#p_15 .ed-tile').count() === 4 && !/verif/i.test(await o.locator('#p_15').innerText()), 'four counts – none of them "to be verified"');
    if (shots) await o.screenshot({ path: shots + '/emp_docs_board.png', fullPage: true });
    // the counts choose; the search – a name, and a paper's number
    await o.locator('#p_15 .ed-tile').nth(2).click(); ok(await o.locator('#p_15 tbody tr').count() === 3, '"Something missing" pressed: the three who miss a paper');
    await o.locator('#p_15 .ed-tile').nth(0).click(); await o.fill('#p_15 input[type=search]', 'bravo'); ok(await o.locator('#p_15 tbody tr').count() === 1 && /Board Bravo/.test(await o.locator('#p_15 tbody').innerText()), 'search by a name');
    await o.fill('#p_15 input[type=search]', 'RIGPN' + tag); await o.waitForTimeout(1800); ok(await o.locator('#p_15 tbody tr').count() === 1 && /Board Alpha/.test(await o.locator('#p_15 tbody').innerText()), 'search by a paper\'s number: who has it');
    ok(!/RIGPN/.test(JSON.stringify(await o.evaluate(() => window.HRAPI('api/hr', { action: 'docsBoard', number: 'RIGPN' })))), 'the answer carries no number of a paper');
    await o.fill('#p_15 input[type=search]', 'zz-nobody'); ok(await o.locator('#p_15 p.none:has-text("Nobody found.")').isVisible(), 'nobody: said');
    await o.fill('#p_15 input[type=search]', ''); await o.selectOption('#p_15 select[aria-label="A paper that is missing"]', 'licence'); ok(await o.locator('#p_15 tbody tr').count() === 1 && /Board Bravo/.test(await o.locator('#p_15 tbody').innerText()), '"Missing: Driving licence": the driver');
    ok((await o.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'no sideways scroll');
  } finally { await b.close(); srv.kill(); }
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
