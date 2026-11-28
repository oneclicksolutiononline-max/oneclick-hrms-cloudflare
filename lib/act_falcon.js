/* FALCON – THE SITE MESS, OPENED FROM HR (23-11-2026, his decision: "falcon la erp madhe nahi hr madhe jodaych karan erp main aahe
 * erp madhe hr aahe ani falcon hr madhe asel … erp sathi pn jas apan attendance sathi keley te ethe pn ek asel"; the pictures N6–N8
 * approved: "ho banaw"). FALCON (Food & Site Operations, Sketchline Industries) is its own product with its own database; HR only
 * vouches for the employee who taps "Mess" in the HR / ERP app:
 *   falconPass – a pass for the employee this sign-in IS: his RCL ID, name, mobile, site, designation and today's first punch-in,
 *                signed with FALCON_HR_SECRET (the word HR and FALCON share – Vercel only, never in a file), good for 2 minutes and
 *                once (FALCON keeps its number). Nothing else of him: no e-mail, birth date, KYC, bank, pay, photo or face.
 *                With it: FALCON's web address (FALCON_URL) – the app opens FALCON's own app, or the web when it is not there.
 *   falconCard – the "Mess" card of his Home: FALCON's answer for HIS site (its messes, where they are, the meal on now by FALCON's
 *                clock, today's dishes), asked by this server with the same word. Only his site's code is sent.
 * Reads only – nothing is written in HR. No SQL step. Until FALCON_URL and FALCON_HR_SECRET are set: "not connected" (the app shows
 * no card). */
'use strict';
const crypto = require('crypto');
const { fail } = require('./http');
const { db } = require('./db');
const R = require('./rules');
const { me, hm, PUNCH } = require('./act_attend');

const PASS_SECONDS = 120;
const enc = encodeURIComponent;
const secret = () => String(process.env.FALCON_HR_SECRET || '').trim();
function falconUrl() {
  const u = String(process.env.FALCON_URL || '').trim().replace(/\/+$/, '');
  return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u) ? u : '';
}
function connected() {
  if (secret().length < 24 || !falconUrl()) throw fail(503, 'FALCON is not connected to HR yet (FALCON_URL and FALCON_HR_SECRET in Vercel).', 'falconoff');
}
// "v1." + base64url(JSON) + "." + base64url(HMAC-SHA256(secret, "falcon-hr-pass.v1." + base64url(JSON))) – read by FALCON (api/_lib/hrpass.js)
function signPass(claims, word) {
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  return 'v1.' + payload + '.' + crypto.createHmac('sha256', word).update('falcon-hr-pass.v1.' + payload).digest('base64url');
}
const mobile10 = v => { const d = String(v || '').replace(/\D/g, '').slice(-10); return /^[6-9]\d{9}$/.test(d) ? d : ''; };

const ACT = {
  async falconPass(s) {
    connected();
    const emp = await me(s);
    const e = ((await db('GET', 'hr_employees?select=mobile,designation:hr_designations(name)&id=eq.' + emp.id)) || [])[0] || {};
    const mob = mobile10(e.mobile);
    if (!mob) throw fail(400, 'Your mobile number is not in your HR record – ask the HR office to add it, then open Mess again.', 'nomobile');
    const day = R.today();
    const first = ((await db('GET', 'hr_punches?select=' + PUNCH + '&employee_id=eq.' + emp.id + '&day=eq.' + day + '&kind=eq.in&order=at&limit=1')) || [])[0];
    const claims = { c: emp.code, n: emp.name, m: mob, s: String(emp.site || '').toUpperCase(), d: String((e.designation && e.designation.name) || ''),
      in: first ? hm(first.at) : null, day: day, exp: Math.floor(Date.now() / 1000) + PASS_SECONDS, jti: crypto.randomBytes(16).toString('hex') };
    return { pass: signPass(claims, secret()), web: falconUrl(), seconds: PASS_SECONDS };
  },
  async falconCard(s) {
    connected();
    // (23-11-2026, asked: "ajun mala ERP and HR madhe FALCON connect disat nahiye") the site of HIS employee record; an OFFICE sign-in
    // that is no employee (the Super Admin, an HR office person): the site open in the app – the card is of a site, nothing of a person.
    // "My HR" (role self) is always an employee: as before.
    const emp = await me(s).catch((e) => { if (s.role !== 'self' && e && e.code === 'noemployee') return { site: s.site }; throw e; });
    let r;
    try {
      r = await fetch(falconUrl() + '/api/hr', { method: 'POST', headers: { Authorization: 'Bearer ' + secret(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ card: { site: String(emp.site || '').toUpperCase() } }), signal: AbortSignal.timeout(8000) });
    } catch (x) { throw fail(502, 'FALCON did not answer.', 'falcon'); }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.ok === false || !Array.isArray(j.messes)) throw fail(502, (j && j.error) || 'FALCON did not answer.', 'falcon');
    const num = v => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
    const t = v => (/^\d{2}:\d{2}$/.test(String(v || '')) ? String(v) : null);
    return {
      site: j.site, now: j.now,
      messes: j.messes.slice(0, 10).map(m => ({ name: R.str(m.name, 80), lat: num(m.lat), lng: num(m.lng), radius_m: num(m.radius_m),
        meal: m.meal ? { meal: R.str(m.meal.meal, 20), from: t(m.meal.from), to: t(m.meal.to), order_by: t(m.meal.order_by), now: !!m.meal.now, parcel_open: !!m.meal.parcel_open } : null,
        dishes: (Array.isArray(m.dishes) ? m.dishes : []).slice(0, 3).map(d => R.str(d, 40)) })),
    };
  },
};
// both are for the person himself – "My HR" (role self) too; an office role has them for his own record
const SELF = ['falconPass', 'falconCard'];
module.exports = { ACT, SELF, signPass, falconUrl, mobile10, PASS_SECONDS };
