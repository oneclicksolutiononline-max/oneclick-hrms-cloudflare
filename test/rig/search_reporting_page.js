// RIG ONLY – (21-11-2026) the stronger Ctrl K (a page by what people call it, a spelling mistake forgiven, HR's own data, never an
// empty list) in a browser, and a reporting person of ANOTHER site – against a local HR server on :3067 and the local test database
// (never live).     timeout 300 node test/rig/search_reporting_page.js     (made-up people only; SHOTS=<folder> keeps the pictures)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), crypto = require('crypto'), path = require('path'), { spawn } = require('child_process');
const { db } = require('../../lib/db');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr');
  const tag = 'SR' + Date.now().toString(36).toUpperCase().slice(-5), site = tag, sites = [{ code: site, name: 'Rig search ' + tag, role: 'super' }], shots = process.env.SHOTS || '';
  const SU = { site: site, email: 'super.' + tag.toLowerCase() + '@rig.test', name: 'Rig super', role: 'super', info: { sites: sites }, origin: 'http://localhost:3067' };
  const OTHER = { site: tag + 'B', email: SU.email, name: 'Rig super', role: 'super', info: { sites: [{ code: tag + 'B', name: 'Other', role: 'super' }] }, origin: SU.origin };
  await ACT.empSave(SU, { name: 'Zubeida Quartz', category: 'staff', mobile: '9' + String(Date.now()).slice(-9), dob: '1991-01-01' });
  await ACT.empSave(OTHER, { name: 'Faraway Boss ' + tag, category: 'staff', mobile: '8' + String(Date.now()).slice(-9), dob: '1980-01-01' });
  await ACT.rbSave(SU, { kind: 'late', name: 'Latecomers ' + tag, valid_from: '2026-11-01', body: { grace_min: 15, free: 3 }, auth: { approve: [{ role: 'ho_hr' }] } });
  // A REPORTING PERSON OF ANOTHER SITE: in the list (his card's words, no photo), and saved
  const me = ((await db('GET', 'hr_employees?select=id&site=eq.' + site)) || [])[0], pk = await ACT.repPick(SU, { q: 'Faraway Boss ' + tag, not: me.id }), boss = pk.rows[0];
  ok(pk.rows.length === 1 && boss.site === tag + 'B' && boss.photo === '', 'the picker finds a person of another site (site ' + (boss && boss.site) + ', his card\'s words only)');
  ok((await ACT.repPick(SU, { q: '', not: me.id })).rows.some(r => r.site !== site), 'the list as it opens has other sites\' people too');
  const set = await ACT.repSet(SU, { id: me.id, manager: boss.id, role: 'primary' }).then(() => 'saved', e => e.message); ok(set === 'saved', 'he is saved as the reporting person: ' + set);
  const srv = spawn(process.execPath, ['dev.js'], { cwd: path.join(__dirname, '..', '..'), env: Object.assign({}, process.env, { PORT: '3067' }), stdio: 'ignore' });
  const t = crypto.randomBytes(32).toString('base64url');
  await db('POST', 'hr_sessions', [{ id_hash: crypto.createHash('sha256').update(t).digest('hex'), site: site, email: SU.email, name: 'Rig super', role: 'super', expires_at: new Date(Date.now() + 900000).toISOString(), info: { sites: sites, siteName: 'Rig search ' + tag, mods: [] } }], 'return=minimal');
  const b = await chromium.launch(), errs = [];
  try {
    await new Promise(r => setTimeout(r, 1200));
    const c = await b.newContext({ viewport: { width: 1440, height: 950 } }); await c.addCookies([{ name: 'rcl_hr', value: t, domain: 'localhost', path: '/' }]); const o = await c.newPage(); o.on('pageerror', e => errs.push(e.message));
    await o.goto('http://localhost:3067/#page=employees'); await o.waitForSelector('text=Zubeida Quartz', { timeout: 20000 });
    await o.keyboard.press('Control+k'); await o.waitForSelector('#dlg_find:not([hidden])'); await o.waitForTimeout(1500);      // (its own data is read when it opens)
    const find = async q => { await o.fill('#find_q', q); await o.waitForTimeout(1500); return (await o.locator('#find_list').innerText()).replace(/\s+/g, ' '); };
    let s = await find('pagar'); ok(/Payroll/.test(s), '"pagar" → Payroll (' + s.slice(0, 60) + ')');
    s = await find('hajeri'); ok(/Attendance/.test(s) && /Muster/.test(s), '"hajeri" → Attendance and Muster');
    s = await find('atendance'); ok(/Attendance/.test(s), 'a spelling mistake ("atendance") → Attendance');
    s = await find('quartz'); ok(/Employees/.test(s) && /Zubeida Quartz/.test(s), 'an employee by a part of his name');
    s = await find('latecomers'); ok(/Rule Book policies/i.test(s) && new RegExp('Latecomers ' + tag).test(s), 'a Rule Book policy by its name');
    if (shots) await o.screenshot({ path: shots + '/find_policy.png' });
    s = await find('zubeda qartz'); ok(/People closest to/i.test(s) && /Zubeida Quartz/.test(s), 'a name spelled wrong: the people closest to it (' + s.slice(0, 70) + ')');
    if (shots) await o.screenshot({ path: shots + '/find_closest.png' });
    s = await find('xqzzwv'); ok(await o.locator('#find_list .fd-i').count() > 3 && /Nothing by .xqzzwv. – the pages of HR/i.test(s) && !/Nothing found/.test(s), 'nothing like it at all: the pages of HR – never an empty list');
    await find('quartz'); await o.keyboard.press('Enter'); await o.waitForSelector('#dlg_emp:not([hidden])', { timeout: 15000 }); ok(/Zubeida Quartz/.test(await o.locator('#d_title').innerText()), 'Enter opens him');
  } finally { await b.close(); srv.kill(); }
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
