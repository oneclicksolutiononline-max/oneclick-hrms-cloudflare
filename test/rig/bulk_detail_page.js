// RIG ONLY – (21-11-2026) the bulk correction page: ONE employee's month exported, and WHAT a correction set right – in a browser
// against a local HR server on :3065 and the local test database (never live), on the rig's demo site (put back when the test ends).
//   timeout 300 node test/rig/bulk_detail_page.js     (SHOTS=<folder> keeps the pictures)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), crypto = require('crypto'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const SITE = 'DEMOBKTX2'; require('./_back')(SITE);
const { db } = require('../../lib/db');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const tag = 'BD' + Date.now().toString().slice(-6), month = '2026-11', sites = [{ code: SITE, name: 'Rig demo', role: 'super' }], shots = process.env.SHOTS || '';
  const srv = spawn(process.execPath, ['dev.js'], { cwd: path.join(__dirname, '..', '..'), env: Object.assign({}, process.env, { PORT: '3065' }), stdio: 'ignore' });
  const t = crypto.randomBytes(32).toString('base64url');
  await db('POST', 'hr_sessions', [{ id_hash: crypto.createHash('sha256').update(t).digest('hex'), site: SITE, email: 'super.' + tag.toLowerCase() + '@rig.test', name: 'Rig super', role: 'super', expires_at: new Date(Date.now() + 900000).toISOString(), info: { sites: sites, siteName: 'Rig demo', mods: [] } }], 'return=minimal');
  const b = await chromium.launch(), errs = [];
  try {
    await new Promise(r => setTimeout(r, 1200));
    const c = await b.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true }); await c.addCookies([{ name: 'rcl_hr', value: t, domain: 'localhost', path: '/' }]); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.route('**/vendor/xlsx-0.20.3.full.min.js', r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync('/home/claude/rclerp/public/vendor/xlsx-0.20.3.full.min.js') }));      // on live the ERP's own address serves it
    await p.goto('http://localhost:3065/#page=muster'); await p.waitForSelector('#p_mus .mz-c', { timeout: 20000 }); await p.waitForTimeout(400);
    await p.click('#p_tools button:has-text("Bulk correction (Excel)")'); await p.waitForSelector('#p_mus input[type=month]', { timeout: 15000 }); await p.fill('#p_mus input[type=month]', month); await p.waitForTimeout(900);
    // a person with an absent day
    const who = await p.evaluate(async month => { const r = await window.HRAPI('api/hr', { action: 'muster', month: month }); for (const w of r.rows) { const i = w.codes.indexOf('A'); if (i > -1) return { code: w.code, name: w.name, i: i, all: r.rows.length }; } return null; }, month);
    if (!who) { console.log('(no absent day left on this rig to test with)'); return; }
    // SOME EMPLOYEES: searched by name, chosen – each stands there by his NAME; two of them, then one taken out
    const other = await p.evaluate(async ({ month, code }) => { const r = await window.HRAPI('api/hr', { action: 'muster', month: month }); const w = r.rows.find(x => x.code !== code); return { code: w.code, name: w.name }; }, { month, code: who.code });
    const pick = async x => { await p.fill('#p_mus .bk-who input', x.name.slice(0, 6)); await p.waitForSelector('#p_mus .bk-sug button', { timeout: 15000 }); await p.locator('#p_mus .bk-sug button', { hasText: x.code }).first().click(); };
    await pick(who); ok(new RegExp(who.name).test(await p.locator('#p_mus .bk-chip').first().innerText()) && /Export his month \(Excel\)/.test(await p.locator('#p_mus .tools').innerText()), 'chosen: he stands there by his NAME (' + (await p.locator('#p_mus .bk-chip').first().innerText()).replace(/\s+/g, ' ') + '), "Export his month (Excel)"');
    await pick(other); ok(await p.locator('#p_mus .bk-chip').count() === 2 && /Export the month of 2 employees \(Excel\)/.test(await p.locator('#p_mus .tools').innerText()), 'a second one chosen: "Export the month of 2 employees (Excel)"');
    if (shots) await p.screenshot({ path: shots + '/bulk_two_employees.png' });
    const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('text=Export the month of 2 employees (Excel)')]); ok(/Attendance_2026-11_2_employees_for_correction\.xlsx/.test(dl2.suggestedFilename()), 'their file: ' + dl2.suggestedFilename());
    const two = await p.evaluate(bytes => { const wb = window.XLSX.read(new Uint8Array(bytes), { type: 'array' }); return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); }, Array.from(fs.readFileSync(await dl2.path())));
    ok(two.length === 3 && [two[1][0], two[2][0]].sort().join() === [who.code, other.code].sort().join(), 'the file has only the two');
    await p.keyboard.press('Escape'); await p.locator('#p_mus .bk-chip', { hasText: other.code }).locator('button').click(); ok(await p.locator('#p_mus .bk-chip').count() === 1, '× takes one out');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('text=Export his month (Excel)')]); ok(new RegExp('Attendance_2026-11_' + who.code + '_for_correction\\.xlsx').test(dl.suggestedFilename()), 'his file: ' + dl.suggestedFilename());
    const bytes = Array.from(fs.readFileSync(await dl.path())), sheet = await p.evaluate(bytes => { const wb = window.XLSX.read(new Uint8Array(bytes), { type: 'array' }); return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); }, bytes);
    ok(sheet.length === 2 && sheet[1][0] === who.code && who.all > 1, 'the file has only him (1 of ' + who.all + ' people)');
    if (shots) await p.screenshot({ path: shots + '/bulk_one_employee.png' });
    // his file corrected (one absent day → P) and imported
    sheet[1][3 + who.i] = 'P'; const made = await p.evaluate(({ sheet, month }) => { const ws = window.XLSX.utils.aoa_to_sheet(sheet), wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, month); return Array.from(new Uint8Array(window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' }))); }, { sheet, month });
    await p.setInputFiles('#p_mus input[type=file]', { name: 'his_month.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(made) }); await p.waitForSelector('#p_mus .rb-site .st-btn.red', { timeout: 20000 });
    await p.fill('#p_mus .rb-site input[type=text]', 'One person ' + tag); await p.click('#p_mus .rb-site .st-btn.red'); await p.waitForSelector('#p_mus h3:has-text("Corrections made")', { timeout: 20000 });
    // WHAT IT SET RIGHT
    const row = p.locator('#p_mus tbody tr', { hasText: 'One person ' + tag }); ok(await row.count() === 1 && await row.locator('button:has-text("See what was set right")').count() === 1, 'the correction is in "Corrections made" with "See what was set right"');
    if (shots) await p.screenshot({ path: shots + '/bulk_list.png' });
    await row.locator('button').click(); await p.waitForSelector('#p_mus button:has-text("All corrections")', { timeout: 15000 }); await p.waitForSelector('#p_mus tbody tr', { timeout: 15000 });
    const head = await p.locator('#p_mus .rb-site').innerText(), body = await p.locator('#p_mus tbody').innerText();
    ok(/1 day set right for 1 employee/.test(head) && new RegExp('One person ' + tag).test(head) && /his_month\.xlsx/.test(head), 'its head: ' + head.replace(/\n/g, ' | ').slice(0, 160));
    ok(body.indexOf(who.code) > -1 && /A → P/.test(body), 'his day: it was A → it became P (' + body.replace(/\s+/g, ' ').slice(0, 80) + ')');
    if (shots) await p.screenshot({ path: shots + '/bulk_seen.png' });
    await p.fill('#p_mus input[type=search]', 'zz-nobody-zz'); ok(await p.locator('#p_mus p.none:has-text("Nobody found.")').isVisible(), 'the search of the page');
    await p.click('#p_mus button:has-text("All corrections")'); await p.waitForSelector('#p_mus h3:has-text("Corrections made")', { timeout: 15000 }); ok(true, 'back to all corrections');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll');
  } finally { await b.close(); srv.kill(); }
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
