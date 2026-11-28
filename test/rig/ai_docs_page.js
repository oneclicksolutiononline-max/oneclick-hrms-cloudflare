// RIG ONLY – (21-11-2026) an employee's papers WITH AI – in a browser against a local HR server on :3066, the local test database and a
// STAND-IN AI provider on this computer (never a real provider, never live): one by one (the papers still to attach, the form filled,
// checked, saved) and all at once (AI says which paper each photo is; the ticked lines are saved).
//   timeout 300 node test/rig/ai_docs_page.js     (made-up people only; SHOTS=<folder> keeps the pictures)
process.env.SUPABASE_URL = process.env.HR_RIG_URL || 'http://127.0.0.1:3140'; process.env.SUPABASE_SECRET_KEY = 'sb_secret_rigkey'; process.env.PORTAL_URL = 'http://127.0.0.1:9/portal'; delete process.env.VERCEL_ENV;
const { chromium } = require('playwright'), crypto = require('crypto'), os = require('os'), path = require('path'), http = require('http'), { spawn } = require('child_process');
const { db } = require('../../lib/db');
(async () => { let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  const { ACT } = require('../../api/hr');
  const tag = 'AD' + Date.now().toString(36).toUpperCase().slice(-5), site = tag, sites = [{ code: site, name: 'Rig papers ' + tag, role: 'super' }], shots = process.env.SHOTS || '';
  const SU = { site: site, email: 'super.' + tag.toLowerCase() + '@rig.test', name: 'Rig super', role: 'super', info: { sites: sites }, origin: 'http://localhost:3066' };
  await ACT.empSave(SU, { name: 'Paper Person', category: 'staff', mobile: '9' + String(Date.now()).slice(-9), dob: '1991-01-10' });
  // the stand-in AI: what it "reads" – by the paper it is told to expect (one by one), else in turn (all at once)
  const READ = { 'Aadhaar card': { kind: 'aadhaar', name: 'PAPER PERSON', number: '999900001111', date_of_birth: '10-01-1991' }, 'PAN card': { kind: 'pan', name: 'PAPER PERSON', number: 'ABCDE1234F', date_of_birth: '01-01-1991' } };
  const TURN = [{ kind: 'bank_passbook', name: 'Paper Person', number: '000111222333' }, { kind: 'licence', name: 'PAPER PERSON', number: 'MH0420110012345', issued_on: '15-08-2011', expires_on: '14-08-2031' }, { kind: '', readable: false, note: 'too dark' }]; let turn = 0, asked = 0;
  const ai = http.createServer((q, r) => { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { asked++; const txt = JSON.stringify(JSON.parse(b || '{}').messages || ''), m = /It should be: ([^.]+)\./.exec(txt), a = m ? (READ[m[1]] || { kind: '' }) : TURN[turn++ % TURN.length];
    r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(Object.assign({ readable: true, note: '' }, a)) }], usage: { input_tokens: 900, output_tokens: 60 } })); }); });
  await new Promise(k => ai.listen(0, '127.0.0.1', k));
  const srv = spawn(process.execPath, ['dev.js'], { cwd: path.join(__dirname, '..', '..'), env: Object.assign({}, process.env, { PORT: '3066', HR_AI_ENABLED: 'true', HR_AI_PROVIDER: 'anthropic', HR_AI_MODEL: 'rig-model', ANTHROPIC_API_KEY: 'rig-key', HR_AI_PRICE: '{"in":3,"out":15}', HR_AI_API_BASE: 'http://127.0.0.1:' + ai.address().port }), stdio: 'ignore' });
  const t = crypto.randomBytes(32).toString('base64url');
  await db('POST', 'hr_sessions', [{ id_hash: crypto.createHash('sha256').update(t).digest('hex'), site: site, email: SU.email, name: 'Rig super', role: 'super', expires_at: new Date(Date.now() + 900000).toISOString(), info: { sites: sites, siteName: 'Rig papers ' + tag, mods: [] } }], 'return=minimal');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), pic = name => ({ name: name, mimeType: 'image/png', buffer: png });
  const b = await chromium.launch(), errs = [];
  try {
    await new Promise(r => setTimeout(r, 1200));
    const c = await b.newContext({ viewport: { width: 1440, height: 1000 } }); await c.addCookies([{ name: 'rcl_hr', value: t, domain: 'localhost', path: '/' }]); const o = await c.newPage(); o.on('pageerror', e => errs.push(e.message));
    await o.goto('http://localhost:3066/#page=employees'); await o.waitForSelector('text=Paper Person', { timeout: 20000 }); await o.click('text=Paper Person');
    await o.waitForSelector('#d_tabs button:has-text("Documents")', { timeout: 15000 }); await o.click('#d_tabs button:has-text("Documents")'); await o.waitForSelector('#o_ai_bar:not([hidden])', { timeout: 15000 });
    ok(await o.locator('#o_ai_one').isVisible() && await o.locator('#o_ai_all').isVisible() && await o.locator('#o_hand').isVisible(), 'Documents: the two AI buttons above the form of before');
    // ONE BY ONE
    await o.click('#o_ai_one'); await o.waitForSelector('#o_ai .ai-steps span.now');
    const steps = await o.locator('#o_ai .ai-steps span').allInnerTexts(); ok(/1 Aadhaar card/.test(steps[0]) && /2 PAN card/.test(steps[1]) && /Bank passbook/.test(steps[2]) && /Other papers/.test(steps[steps.length - 1]) && await o.locator('#o_hand').isHidden(), 'the steps: ' + steps.join(' → '));
    await o.setInputFiles('#o_ai .ai-pic input[type=file]', pic('aadhaar.png')); await o.waitForSelector('#o_ai .grid input[type=text]', { timeout: 20000 });
    ok(await o.inputValue('#o_ai .grid input[type=text]') === '999900001111' && /AI read it: Aadhaar card/.test(await o.locator('#o_ai').innerText()), 'Aadhaar: read, its number in the form');
    ok(/Name on the paper: PAPER PERSON same as his record/.test((await o.locator('#o_ai').innerText()).replace(/\s+/g, ' ')) && /Date of birth on the paper: 10-01-1991 same as his record/.test((await o.locator('#o_ai').innerText()).replace(/\s+/g, ' ')), 'name and date of birth beside his record: the same');
    const before = ((await db('GET', 'hr_employee_docs?select=id&created_by=eq.' + encodeURIComponent(SU.email))) || []).length; ok(before === 0, 'read – nothing is saved yet');
    await o.click('#o_ai button:has-text("Save and next")'); await o.waitForSelector('#o_ai .ai-steps span.done', { timeout: 15000 }); ok(/2 PAN card/.test(await o.locator('#o_ai .ai-steps span.now').innerText()), 'saved – the next paper: PAN card');
    await o.setInputFiles('#o_ai .ai-pic input[type=file]', pic('pan.png')); await o.waitForSelector('#o_ai .grid input[type=text]', { timeout: 20000 });
    ok(/his record says 10-01-1991 – check/.test(await o.locator('#o_ai').innerText()) && await o.inputValue('#o_ai .grid input[type=text]') === 'ABCDE1234F', 'PAN: the date of birth differs from his record – said');
    if (shots) await o.screenshot({ path: shots + '/ai_docs_one.png', fullPage: true });
    await o.click('#o_ai button:has-text("Skip for now")'); ok(/3 Bank passbook/.test(await o.locator('#o_ai .ai-steps span.now').innerText()), 'skipped – nothing saved of it, the next paper');
    // ALL AT ONCE
    await o.click('#o_ai button:has-text("All at once instead")'); await o.waitForSelector('#o_ai input[type=file][multiple]');
    await o.setInputFiles('#o_ai input[type=file]', [pic('IMG_1.png'), pic('IMG_2.png'), pic('IMG_3.png')]); await o.waitForSelector('#o_ai .ai-say:has-text("ready")', { timeout: 40000 });
    const rows = o.locator('#o_ai tbody tr'); ok(await rows.count() === 3, 'three papers, three lines');
    ok(await rows.nth(0).locator('select').inputValue() === 'bank_passbook' && await rows.nth(0).locator('input[type=checkbox]').isChecked() && await rows.nth(0).locator('input[type=text]').inputValue() === '000111222333', 'line 1: AI says Bank passbook – ticked, its number');
    ok(await rows.nth(1).locator('select').inputValue() === 'licence' && await rows.nth(1).locator('input[type=date]').nth(1).inputValue() === '2031-08-14' && await rows.nth(1).locator('input[type=date]').nth(1).isEnabled(), 'line 2: Driving licence with "valid up to"');
    ok(await rows.nth(2).locator('select').inputValue() === '' && !(await rows.nth(2).locator('input[type=checkbox]').isChecked()) && /AI could not tell/.test(await rows.nth(2).innerText()), 'line 3: not clear – not ticked, the kind is chosen by hand');
    ok(/2 ready · 1 to look at/.test(await o.locator('#o_ai .ai-say').innerText()) && /Save 2 ticked papers/.test(await o.locator('#o_ai .acts button').innerText()), 'the count: 2 ready, 1 to look at');
    if (shots) await o.screenshot({ path: shots + '/ai_docs_all.png', fullPage: true });
    await o.click('#o_ai .acts button'); await o.waitForSelector('#o_ai tbody tr:nth-child(2) .st:has-text("Attached")', { timeout: 20000 });
    const kept = ((await db('GET', 'hr_employee_docs?select=kind,number,expires_on,status&created_by=eq.' + encodeURIComponent(SU.email) + '&order=kind')) || []);
    ok(kept.map(k => k.kind).join(',') === 'aadhaar,bank_passbook,licence' && kept[2].expires_on === '2031-08-14' && kept.every(k => k.status === 'submitted'), 'in his record: ' + kept.map(k => k.kind + ' (' + k.status + ')').join(', ') + ' – submitted, to be verified as always');
    ok(asked === 5, 'the AI was asked once a photo (' + asked + ')');
    await o.click('#o_ai button:has-text("Close AI")'); await o.waitForSelector('#o_rows li', { timeout: 15000 }); ok(await o.locator('#o_hand').isVisible() && await o.locator('#o_rows li').count() === 3, 'closed: the list of his papers, three attached');
    ok((await o.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'no sideways scroll');
  } finally { await b.close(); srv.kill(); ai.close(); }
  console.log((n - bad) + ' passed, ' + bad + ' failed; page errors:', errs.length ? errs : 'none'); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
