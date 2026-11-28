/* SIGN-IN THROUGH THE PORTAL – the only way into HR (the Portal is the one sign-in and the one place access is given).
 * The Portal sends the browser here with a TICKET after "#sso=" (it never reaches a server log): who, which site, Admin or
 * User (or the Super Admin), his other modules on that site and every site where he has HR – SIGNED by the Portal (ES256),
 * valid 60 seconds. Checked here: the signature with the Portal's PUBLIC key (<PORTAL_URL>/api/jwks – kept 10 minutes, asked
 * again at most every 5 s for a key not known yet), who made it (iss = PORTAL_URL), for whom (aud = "hr"), its time
 * and its parts. That a ticket is used ONCE is checked in the database (hr_tickets – api/sso.js). */
'use strict';
const PG = require('./pages');      // (19-11-2026) an HR User's pages
const crypto = require('crypto');
const { fail } = require('./http');

// 'hr' = the HR office's people (HR Admin / HR User of the site); 'hrme' = "My HR": an employee who uses HR only for himself –
// his own attendance, leave and payslip (12-11-2026). The Portal lists both as modules; nothing of the Portal is changed for it.
const AUD = 'hr', AUD_SELF = 'hrme', EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
function url() {
  const u = String(process.env.PORTAL_URL || '').trim().replace(/\/+$/, '');
  // (the Portal may also be served under a path of the one address, e.g. https://erp…/portal)
  if (/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[a-z0-9-]{1,30})?$/i.test(u) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[a-z0-9-]{1,30})?$/i.test(u)) return u;
  return '';
}
const bad = why => fail(401, 'The Portal sign-in could not be accepted (' + why + ') – open HR again from the Portal.', 'ticket');

let KEYS = { at: 0, from: '', keys: [] };
async function keys(fresh) {
  const from = url();
  if (KEYS.from === from && KEYS.at && Date.now() - KEYS.at < (fresh ? 5000 : 600000)) return KEYS.keys;
  let j = null;
  try { const r = await fetch(from + '/api/jwks', { signal: AbortSignal.timeout(10000) }); if (r.ok) j = await r.json(); } catch (e) { j = null; }
  if (!j) { if (KEYS.from === from && KEYS.keys.length) return KEYS.keys; throw bad('the Portal could not be reached'); }
  KEYS = { at: Date.now(), from: from, keys: Array.isArray(j.keys) ? j.keys : [] };
  return KEYS.keys;
}
// a module's address as the Portal gives it (https only; http only for this computer, for tests); '' = none
const okUrl = u => { u = String(u || '').trim().replace(/\/+$/, ''); return /^https:\/\/[a-z0-9.-]+(:\d+)?(\/[a-z0-9-]{1,30})?$/i.test(u) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[a-z0-9-]{1,30})?$/i.test(u) ? u : ''; };
const part = s => { try { return JSON.parse(Buffer.from(String(s), 'base64url').toString('utf8')); } catch (e) { return null; } };

async function verify(ticket, now) {
  const from = url();
  if (!from) throw fail(500, 'HR is not linked to the Portal: add PORTAL_URL (https://lion.sketchline.si/portal) in Vercel → Environment Variables, then Redeploy.', 'setup');
  const t = String(ticket || '');
  if (t.length > 8000 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t)) throw bad('not a ticket');
  const [h64, b64, s64] = t.split('.'), head = part(h64), c = part(b64);
  if (!head || !c || head.alg !== 'ES256' || !head.kid) throw bad('not a ticket of the Portal');
  let jwk = (await keys(false)).find(k => k.kid === head.kid);
  if (!jwk) jwk = (await keys(true)).find(k => k.kid === head.kid);
  if (!jwk) throw bad('unknown key');
  let ok = false;
  try { ok = crypto.verify('sha256', Buffer.from(h64 + '.' + b64), { key: crypto.createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s64, 'base64url')); } catch (e) { ok = false; }
  if (!ok) throw bad('the signature does not match');
  const sec = Math.floor((now || Date.now()) / 1000);
  if (c.iss !== from) throw bad('made by another Portal');
  if (c.aud !== AUD && c.aud !== AUD_SELF) throw bad('made for another module');
  if (typeof c.exp !== 'number' || typeof c.iat !== 'number' || c.exp - c.iat > 120) throw bad('no proper time');
  if (c.exp < sec - 5) throw bad('it ran out – it is valid for one minute');
  if (c.iat > sec + 60) throw bad('made in the future – check the clock');
  const email = String(c.sub || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 120) throw bad('no proper email');
  if (!/^[A-Z0-9]{1,12}$/.test(String(c.site || ''))) throw bad('no proper site');
  if (!/^[0-9a-f]{16,64}$/.test(String(c.jti || ''))) throw bad('no ticket number');
  if (['admin', 'user'].indexOf(c.role) === -1) throw bad('no proper role');
  const list = (a, f) => (Array.isArray(a) ? a : []).slice(0, 40).map(f).filter(Boolean);
  /* (21-11-2026, his decision: "konala kay access deycha te hr rule book madhe gheu nko – access che je kahi sagle asel te portal madhe
   * asel, jas apan mechanical ch keley … portal madhun je access asel tech kam, ho hr aso ki site hr admin or user") THE PORTAL GIVES
   * THE ACCESS: a ticket of a Portal that does (acc = 1) names, for THIS person on each of his HR sites, the things he may do (can –
   * the keys of lib/powers.js; a thing not named is not his) and whether he is HO HR there (ho). A ticket without it (a Portal of
   * before): as before – "Site HR access" of the Rule Book and the HO HR list. */
  const acc = c.aud !== AUD_SELF && c.acc === 1, office = c.aud !== AUD_SELF && c.super !== true;
  const can = v => (Array.isArray(v) ? v : []).slice(0, 120).map(String).filter(k => /^[a-z][a-z0-9_]{1,29}$/.test(k));
  // the Super Admin (his ticket says so); a HR Admin or User of the site (the Portal: Users & Access)
  return { email: email, name: String(c.name || email).slice(0, 80), site: c.site, siteName: String(c.siteName || c.site).slice(0, 80),
    role: c.aud === AUD_SELF ? 'self' : c.super === true ? 'super' : c.role, jti: c.jti, exp: c.exp,
    mods: list(c.mods, m => m && /^[a-z]{2,20}$/.test(String(m.key)) ? { key: m.key, name: String(m.name || m.key).slice(0, 40), url: okUrl(m.url) } : null),
    /* (14-11-2026, "All sites") his other sites of HR – and WHO HE IS on each (the Portal writes it into the ticket: Admin or User;
     * the Super Admin is the Super Admin everywhere). A site without a role is only a name in the site switch – nothing is done
     * on it without opening it. */
    sites: list(c.sites, s => s && /^[A-Z0-9]{1,12}$/.test(String(s.code)) ? Object.assign({ code: s.code, name: String(s.name || s.code).slice(0, 80) },
      c.aud === AUD_SELF ? {} : c.super === true ? { role: 'super' } : ['admin', 'user'].indexOf(s.role) > -1 ? { role: s.role } : {},
      c.aud !== AUD_SELF && c.super !== true && s.role === 'user' && PG.clean(s.pages) ? { pages: PG.clean(s.pages) } : {},      // (19-11-2026) an HR User's pages there
      acc && office && ['admin', 'user'].indexOf(s.role) > -1 ? { can: can(s.can), ho: s.ho === true } : {}) : null),      // (21-11-2026) what he may do there, as the Portal gave it
    acc: acc, can: acc && office ? can(c.can) : null, ho: acc && office ? c.ho === true : null,
    /* (19-11-2026) an HR User's pages on this site, as the Super Admin gave them in the Portal (lib/pages.js) – none = as before */
    pages: c.aud !== AUD_SELF && c.super !== true && c.role === 'user' ? PG.clean(c.pages) : null,
    /* (18-11-2026) the e-mail he verified himself at the Portal and his mobile number (Portal of 18-11-2026; none before) – the
     * employee of an ERP user whose user ID is not his real e-mail is found by them (act_attend me) */
    login: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.login || '')) ? String(c.login).toLowerCase().slice(0, 120) : '',
    mobile: /^[6-9]\d{9}$/.test(String(c.mobile || '')) ? String(c.mobile) : '',
    /* (27-11-2026, the Portal's step 16 – his words: "sadhya hr modual connect kruya") HR's SUBSCRIPTION for this person on this site,
     * as the Portal says it: s = ok / trial / due / paused / free, who = company / employee, till, grace (lib/paygate.js); none = as before */
    pay: payOf(c.pay) };
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function payOf(v) {
  if (!v || typeof v !== 'object' || ['ok', 'trial', 'due', 'paused', 'free'].indexOf(v.s) < 0) return null;
  return Object.assign({ s: v.s, who: v.who === 'employee' ? 'employee' : 'company' }, DAY.test(String(v.till || '')) ? { till: v.till } : {}, DAY.test(String(v.grace || '')) ? { grace: v.grace } : {});
}
module.exports = { url, verify, AUD, AUD_SELF };
