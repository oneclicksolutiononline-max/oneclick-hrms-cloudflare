// RIG ONLY (23-11-2026, asked: "15 minute che theu nko lagech hoyla haw") – the HR page in a browser, every server answer made up (no
// database, no Portal): a sign-in it had is freshened at once; when the fresh sign-in brings
// another "can", the page follows (the "Add employee" button appears) – without reloading.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..', 'public');      //   timeout 120 node test/rig/access_now_page.js
const srv = http.createServer((q, r) => { const f = path.join(ROOT, (q.url.split('?')[0].replace(/^\/hr/, '') || '/index.html').replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(b); }); });
(async () => {
  await new Promise((ok) => srv.listen(4188, ok));
  let canAdd = false, gos = 0, ssos = 0, inits = 0;
  const me = { signedIn: true, ok: true, portal: 'http://127.0.0.1:4188/portal', user: { email: 'a@example.invalid', name: 'Rig Admin', role: 'admin' }, site: 'S1', siteName: 'Site', mods: ['hr'], sites: [{ code: 'S1', name: 'Site', role: 'admin' }] };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1300, height: 800 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route('**/portal/api/go**', (r) => { gos++; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ticket: 't' + gos }) }); });
  await p.route('**/hr/api/me', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(me) }));
  await p.route('**/hr/api/sso', (r) => { ssos++; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({}, me, { signedIn: undefined })) }); });
  await p.route('**/hr/api/hr', async (r) => {
    const x = JSON.parse(r.request().postData() || '{}');
    if (x.action === 'init') { inits++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, site: 'S1', role: 'admin', signin: false, ho: false, can: { emp_add: canAdd, emp_edit: true, emp_import: false }, sites: [], categories: [], pages: null, departments: [], designations: [] }) }); }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, rows: [], counts: {}, list: [] }) });
  });
  let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } else console.log('ok  ', t); };
  await p.goto('http://127.0.0.1:4188/hr/#page=employees'); await p.waitForTimeout(2500);
  ok(gos >= 1 && ssos >= 1, 'a sign-in it had: a fresh ticket asked at once (' + gos + ' ticket, ' + ssos + ' sign-in)');
  ok(await p.locator('#b_add').isHidden(), '"Add" hidden – not given');
  canAdd = true;                                                       // the Super Admin gives it in the Portal
  await p.evaluate(() => { window.dispatchEvent(new Event('focus')); }); await p.waitForTimeout(1500);
  ok(gos === 1, 'back into view within 15 s: not asked again (' + gos + ')');
  await p.waitForTimeout(14500); await p.evaluate(() => { window.dispatchEvent(new Event('focus')); }); await p.waitForTimeout(2000);
  ok(gos === 2, 'back into view after 15 s: a fresh ticket (' + gos + ')');
  ok(await p.locator('#b_add').isVisible(), '… and "Add" appears without reloading (init read ' + inits + ' times)');
  ok(errs.length === 0, 'no page error' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log((n - bad) + ' passed, ' + bad + ' failed'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });
