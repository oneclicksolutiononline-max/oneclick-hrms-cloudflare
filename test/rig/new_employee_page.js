// RIG ONLY – (21-11-2026, step 21) "New employees" in a browser against the local viewer on :3062 (a made-up Super Admin of the rig's
// test site; never live): the four steps with a paper, Save draft, Send, the card under "Added by me", Open → Approve → the employee is
// made with his code. The Portal is not there on the rig: his sign-in is not asked here.   timeout 300 node test/rig/new_employee_page.js [folder]
process.env.SUPABASE_URL = 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), { db } = require('../../lib/db'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const errs = []; let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); }, shots = process.argv[2] || '';
  const tag = Date.now().toString(36).toUpperCase().slice(-5), name = 'Nava Manus ' + tag, mail = ('nava.' + tag + '@rig.test').toLowerCase(), mobile = '9' + String(Date.now()).slice(-9);
  const jpg = path.join(os.tmpdir(), 'rig-paper-' + tag + '.jpg'); fs.writeFileSync(jpg, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), Buffer.alloc(600, 7), Buffer.from([0xff, 0xd9])]));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 950 } }); p.on('pageerror', e => errs.push(e.message));
  try {
    await p.goto('http://localhost:3062/#page=newemp'); await p.waitForSelector('#ne_new', { timeout: 25000 });
    ok(await p.locator('#tabs [data-page=newemp]').count() === 1, 'the menu has "New employees"'); ok(/Goes to:/.test(await p.locator('#p_newemp .fl-bar').innerText()), 'it says where a new employee goes');
    await p.click('#ne_new'); await p.waitForSelector('#ne_step1'); ok(await p.locator('.ne-steps button').count() === 4, 'four steps');
    await p.selectOption('#ne_kind', 'aadhaar'); await p.setInputFiles('#ne_file', jpg); await p.waitForSelector('#ne_step1 .fl-step', { timeout: 20000 }); ok(/Aadhaar card/.test(await p.locator('#ne_step1').innerText()), 'step 1: his paper is kept');
    if (shots) await p.screenshot({ path: shots + '/NEW_1_papers.png' });
    await p.click('#ne_next'); await p.fill('#ne_name', name); await p.selectOption('#ne_cat', 'staff'); await p.fill('#ne_dob', '1996-06-14'); await p.fill('#ne_mobile', mobile);
    if (shots) await p.screenshot({ path: shots + '/NEW_2_details.png' });
    await p.click('#ne_save'); await p.waitForSelector('#toast:not([hidden])'); ok(/Draft saved/.test(await p.locator('#toast').innerText()), 'step 2: Save draft');
    await p.click('#ne_next'); await p.waitForSelector('#ne_places'); ok(/Reporting persons/.test(await p.locator('#ne_step3').innerText()), 'step 3: site, work places, reporting persons');
    await p.click('#ne_next'); await p.fill('#ne_email', mail); await p.fill('#ne_wa', mobile); ok(/Goes to/.test(await p.locator('.fl-sheet').innerText()), 'step 4: e-mail, WhatsApp, where it goes');
    if (shots) await p.screenshot({ path: shots + '/NEW_4_send.png' });
    await p.click('#ne_send'); await p.waitForSelector('.fl-sheet', { state: 'detached', timeout: 20000 }); await p.waitForSelector('#ne_list .ne-card', { timeout: 15000 });
    const card = p.locator('#ne_list .ne-card', { hasText: name }); ok(await card.count() === 1 && /Waiting/.test(await card.innerText()) && /waits for/.test(await card.innerText()), '"Added by me": sent, waiting – ' + (await card.innerText()).replace(/\s+/g, ' ').slice(0, 110));
    const f = ((await db('GET', 'hr_flows?select=id,status,body&kind=eq.new_employee&order=asked_at.desc&limit=1')) || [])[0]; ok(f.status === 'pending' && f.body.form.name === name && f.body.docs.length === 1 && f.body.form.whatsapp === mobile, 'kept: the form, one paper, the WhatsApp number');
    await card.locator('button', { hasText: 'Open' }).click(); await p.waitForSelector('#ne_yes', { timeout: 15000 }); const sh = (await p.locator('.fl-sheet').innerText()).replace(/\s+/g, ' '); ok(sh.indexOf(mail) > -1 && /Papers \(1\)/.test(sh) && /Aadhaar card/.test(sh), 'opened: his details and his paper');
    if (shots) await p.screenshot({ path: shots + '/NEW_open.png' });
    await p.click('#ne_yes'); await p.waitForSelector('.fl-sheet', { state: 'detached', timeout: 20000 }); await p.waitForFunction(n => { const c = [...document.querySelectorAll('#ne_list .ne-card')].find(x => x.innerText.indexOf(n) > -1); return c && /Employee code/.test(c.innerText); }, name, { timeout: 20000 });
    const emp = ((await db('GET', 'hr_employees?select=code,name,site&email=eq.' + encodeURIComponent(mail))) || [])[0]; const after = (await p.locator('#ne_list .ne-card', { hasText: name }).innerText()).replace(/\s+/g, ' ');
    ok(emp && after.indexOf(emp.code) > -1 && /Approved/.test(after), 'approved (the Super Admin): the employee is made – ' + emp.code + ' – and his code is on the card');
    ok(/Give sign-in|Sign-in/.test(after), 'his sign-in: asked of the Portal (not there on the rig) – the card says what to do');
    if (shots) { await p.waitForTimeout(600); await p.screenshot({ path: shots + '/NEW_card.png' }); }
    await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(400); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'a phone: no side scroll');
    ok(errs.length === 0, 'no page error: ' + errs.join(' | '));
  } finally { await b.close(); fs.unlinkSync(jpg); }
  console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('STOPPED', e && e.stack || e); process.exit(1); });
