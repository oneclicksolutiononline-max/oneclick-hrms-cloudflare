/* (23-11-2026, his decision: "HR cha data base FALCON la connect kr … all RCL che je astil … new site … new employee HR madhe aala tri
 * te yat yeyla hawa"; the list may be kept in FALCON – his yes of 23-11-2026 to the plan: only these fields, HR stays the master)
 * EVERY EMPLOYEE OF EVERY SITE, for FALCON's server only (FALCON – Food & Site Operations, Sketchline Industries: the site mess).
 * It answers ONLY with FALCON_HR_SECRET (a long random word set by him in Vercel – here and in FALCON's Vercel; never in a file).
 * It only READS – nothing is written in HR, nothing of HR is changed, no SQL step. It gives ONLY, of each employee: his id and code
 * (the RCL ID), name, designation, category, site, mobile, status (incomplete / pending / active / left) and the day he left.
 * Nothing else of a person leaves this way (no birth date, e-mail, KYC, bank, pay, photo or face). A demo site's made-up people
 * (HR_DEMO_SITES) are left out. A new site and a new employee are in the list by themselves.
 *   POST { offset?, limit? ≤ 1000 }  →  { employees: [{ id, code, name, designation, category, site, mobile, status, left }], next }
 *   (next: the offset of the following page, or null at the end) */
'use strict';
const crypto = require('crypto');
const { handler, readBody, send, fail } = require('../lib/http');
const { db } = require('../lib/db');
const demo = require('../lib/demo');
const COLS = 'id,code,name,category,site,mobile,status,left_on,designation:hr_designations(name)';
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function allowed(req) {
  const s = String(process.env.FALCON_HR_SECRET || '').trim();          // (a newline pasted with the value in Vercel is not part of it)
  if (s.length < 24) throw fail(503, 'FALCON is not connected to HR here (FALCON_HR_SECRET in Vercel).', 'setup');
  if (!same(String(req.headers.authorization || ''), 'Bearer ' + s)) throw fail(401, 'Refused.', 'denied');
}
module.exports = handler(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only.' });
  allowed(req);
  const x = await readBody(req) || {};
  const offset = Math.max(0, Math.floor(Number(x.offset) || 0)), limit = Math.max(1, Math.min(1000, Math.floor(Number(x.limit) || 1000)));
  const hide = demo.list().length ? '&site=not.in.(' + demo.list().join(',') + ')' : '';
  const rows = await db('GET', 'hr_employees?select=' + COLS + hide + '&order=code.asc&offset=' + offset + '&limit=' + limit) || [];
  return send(res, 200, { employees: rows.map(r => ({ id: String(r.id), code: String(r.code || ''), name: String(r.name || ''),
    designation: String((r.designation && r.designation.name) || ''), category: String(r.category || ''), site: String(r.site || '').toUpperCase(),
    mobile: String(r.mobile || ''), status: String(r.status || ''), left: r.left_on ? String(r.left_on).slice(0, 10) : '' })),
    next: rows.length === limit ? offset + limit : null });
});
module.exports.COLS = COLS;
