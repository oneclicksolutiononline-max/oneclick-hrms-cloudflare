// RIG ONLY – (21-11-2026) an employee's page: the tabs "Documents" and "Policies" – in a browser against a local HR server on :3064
// and the local test database (never live): his papers stand in the page (attach, a newer one, remove, open), the same box still opens
// from Overview; the policies that count for him today, and another one given to him by name from a date.
//   timeout 300 node test/rig/emp_tabs_page.js     (made-up people only; SHOTS=<folder> keeps the pictures)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), crypto = require('crypto'), os = require('os'), path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const { db } = require('../../lib/db');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr');
  const tag = 'ET' + Date.now().toString(36).toUpperCase().slice(-5), site = tag, sites = [{ code: site, name: 'Rig tabs ' + tag, role: 'super' }];
  const SU = { site: site, email: 'super.' + tag.toLowerCase() + '@rig.test', name: 'Rig super', role: 'super', info: { sites: sites }, origin: 'http://localhost:3064' }, shots = process.env.SHOTS || os.tmpdir();
  await ACT.empSave(SU, { name: 'Tabs Person', category: 'staff', mobile: '9' + String(Date.now()).slice(-9), dob: '1991-01-01' });
  const siteP = await ACT.rbSave(SU, { kind: 'late', name: 'Late site ' + tag, valid_from: '2026-11-01', body: { grace_min: 15, free: 3 }, auth: { approve: [{ role: 'ho_hr' }] } });
  const ownP = await ACT.rbSave(SU, { kind: 'late', name: 'Late own ' + tag, valid_from: '2026-11-01', body: { grace_min: 30, free: 3 }, auth: { approve: [{ role: 'ho_hr' }] } });
  await ACT.rbDefault(SU, { kind: 'late', policy_id: siteP.id, valid_from: '2026-11-01' });
  const srv = spawn(process.execPath, ['dev.js'], { cwd: path.join(__dirname, '..', '..'), env: Object.assign({}, process.env, { PORT: '3064' }), stdio: 'ignore' });
  const t = crypto.randomBytes(32).toString('base64url');
  await db('POST', 'hr_sessions', [{ id_hash: crypto.createHash('sha256').update(t).digest('hex'), site: site, email: SU.email, name: 'Rig super', role: 'super', expires_at: new Date(Date.now() + 900000).toISOString(), info: { sites: sites, siteName: 'Rig tabs ' + tag, mods: [] } }], 'return=minimal');
  const b = await chromium.launch(), errs = [], f = path.join(os.tmpdir(), 'rcl-hr-' + tag + '.pdf'); fs.writeFileSync(f, '%PDF-1.4 rig paper\n%%EOF');
  try {
    await new Promise(r => setTimeout(r, 1200));
    const c = await b.newContext({ viewport: { width: 1440, height: 950 } }); await c.addCookies([{ name: 'rcl_hr', value: t, domain: 'localhost', path: '/' }]); const o = await c.newPage(); o.on('pageerror', e => errs.push(e.message));
    o.on('dialog', d => d.accept('Attached by mistake'));
    await o.goto('http://localhost:3064/#page=employees'); await o.waitForSelector('text=Tabs Person', { timeout: 20000 }); await o.click('text=Tabs Person');
    await o.waitForSelector('#d_tabs button:has-text("Policies")', { timeout: 15000 });
    const tabs = await o.locator('#d_tabs button').allInnerTexts(); ok(tabs.some(x => /^Documents/.test(x)) && tabs.some(x => /^Policies/.test(x)) && /^Overview/.test(tabs[0]), 'the tabs: ' + tabs.join(' | '));
    // DOCUMENTS: the box stands in the page, not over it
    await o.click('#d_tabs button:has-text("Documents")'); await o.waitForSelector('#d_pbody .sheet.inl #o_kind option', { state: 'attached', timeout: 15000 });
    ok(await o.locator('#dlg_docs').isHidden() && await o.locator('#d_pbody #o_add').isVisible() && await o.locator('#d_pbody [data-close]').isHidden(), 'his papers stand in the page (no window over it, no "Close")');
    ok(/No document attached yet/.test(await o.locator('#d_pbody').innerText()), 'nothing attached yet');
    await o.selectOption('#o_kind', { index: 0 }); await o.fill('#o_number', 'RIG-1'); await o.setInputFiles('#o_file', f); await o.click('#o_add');
    await o.waitForSelector('#d_pbody #o_rows li', { timeout: 15000 }); ok(/RIG-1/.test(await o.locator('#o_rows').innerText()) && await o.locator('#dlg_docs').isHidden(), 'attached – the list in the page shows it, still no window');
    const btns = (await o.locator('#o_rows li button').allInnerTexts()).join(' | '); ok(/Edit/.test(btns) && /Change/.test(btns) && /Delete/.test(btns) && /Open/.test(btns), '(21-11-2026) on the paper: ' + btns);
    ok(!/Submitted|Under verification|Verified/.test(await o.locator('#o_rows').innerText()), 'attached = there: no "Submitted", nothing waits to be verified');
    // EDIT: its number, in its own line
    await o.click('#o_rows li button:has-text("Edit")'); await o.fill('#o_rows .doc-ed input[type=text]', 'RIG-2'); await o.click('#o_rows .doc-ed button:has-text("Save")'); await o.waitForSelector('#o_rows li b:has-text("RIG-2")', { timeout: 15000 }); ok(true, 'Edit: the number changed to RIG-2');
    // CHANGE: a new file in its place – the old one leaves the list of the attached ones and stays in the record
    await o.click('#o_rows li:not(.off) button:has-text("Change")'); ok(/takes the place of/.test(await o.locator('#o_repl').innerText()), 'Change: says which paper the new file replaces'); await o.setInputFiles('#o_file', f); await o.click('#o_add'); await o.waitForSelector('#o_rows li.off', { timeout: 15000 });
    ok(await o.locator('#o_rows li:not(.off)').count() === 1 && /Replaced by a newer paper/.test(await o.locator('#o_rows li.off').innerText()), 'changed: one paper attached, the old one kept in the record');
    if (process.env.SHOTS) await o.screenshot({ path: shots + '/emp_tab_documents.png', fullPage: true });
    await o.click('#o_rows li:not(.off) button:has-text("Delete")'); await o.waitForFunction(() => document.querySelectorAll('#o_rows li:not(.off)').length === 0, null, { timeout: 15000 }); ok(/Attached by mistake/.test(await o.locator('#o_rows').innerText()), 'Delete (with the reason): it leaves the list of the attached ones – and stays in the record');
    // POLICIES: what counts for him today; another one given to him by name
    await o.click('#d_tabs button:has-text("Policies")'); await o.waitForSelector('#d_pbody table tbody tr', { timeout: 15000 });
    ok((await o.locator('#dlg_docs .sheet').count()) === 1, 'the papers\' box is back in its own place');
    const row = o.locator('#d_pbody tbody tr', { hasText: 'Late coming' }); ok(new RegExp('Late site ' + tag).test(await row.innerText()) && /The site's/.test(await row.innerText()), 'Late coming: the site\'s policy');
    ok((await o.locator('#d_pbody tbody tr').count()) === 6 && /No policy – the rules of before/.test(await o.locator('#d_pbody tbody').innerText()), 'the six kinds; a kind without a policy says so');
    await row.locator('button:has-text("Change")').click(); await o.selectOption('#d_pbody .ep-card select', String(ownP.id)); await o.fill('#d_pbody .ep-card input[type=date]', '2026-11-01'); await o.click('#d_pbody .ep-card button:has-text("Give")');
    await o.waitForSelector('#d_pbody tbody tr:has-text("His own")', { timeout: 15000 }); ok(new RegExp('Late own ' + tag).test(await o.locator('#d_pbody tbody tr', { hasText: 'Late coming' }).innerText()), 'given to him by name: his own policy counts');
    if (process.env.SHOTS) await o.screenshot({ path: shots + '/emp_tab_policies.png', fullPage: true });
    // the box of Overview still opens as a window
    await o.click('#d_tabs button:has-text("Overview")'); await o.click('#d_docs'); await o.waitForSelector('#dlg_docs:not([hidden]) #o_rows li', { timeout: 15000 }); ok(await o.locator('#dlg_docs [data-close]').isVisible(), 'Overview → Documents: the window as before, with "Close"');
    await o.click('#dlg_docs [data-close]');
    ok((await o.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'no sideways scroll');
  } finally { await b.close(); srv.kill(); }
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
