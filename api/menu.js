/* GET /menu.json (→ /api/menu) – the pages of HR for the menu of the screen around it (Mechanical's dark menu): only the pages
 * this person has. Before the first sign-in here nobody is known: every page is listed – the page itself then opens only what he
 * has. (12-11-2026, Phase 1: the Employee Master and its two lists.) */
'use strict';
const { handler, send } = require('../lib/http');
const ses = require('../lib/session');
const PG = require('../lib/pages');
const PAGES = [
  { key: 'dashboard', name: 'Dashboard', who: 'all' },      // the attendance dashboard – the first page
  { key: 'employees', name: 'Employees', who: 'all' },
  { key: 'attendance', name: 'Attendance', who: 'all' },      // (step 4) the day's punches; work places (geofences); the phones
  { key: 'places', name: 'Work places', who: 'all' },
  { key: 'muster', name: 'Muster', who: 'all' },      // (step 5) the month; requests; shifts, holidays, rules
  { key: 'requests', name: 'Requests', who: 'all' },
  { key: 'phones', name: 'Phones', who: 'all' },
  { key: 'rulebook', name: 'Rule Book', who: 'all' },      // (18-11-2026) every rule in one place: policies, shifts & holidays, face, powers, company policies
  { key: 'leave', name: 'Leave', who: 'all' },      // (step 7) leave: requests, balances, the policy
  { key: 'month', name: 'Month verification', who: 'all' },
  { key: 'tracking', name: 'Location tracking', who: 'admin', thing: 'track_see' },      // (20-11-2026, step 20) on duty: IN → OUT      // (step 10) the month: the site's HR verifies, the HO HR approves
  { key: 'payroll', name: 'Payroll', who: 'ho' },      // (step 12) the month's pay – the HO HR and the Super Admin only
  { key: 'lists', name: 'Lists', who: 'admin', thing: 'lists' },      // (step 6) the pick-lists of the profile and what is compulsory
  { key: 'departments', name: 'Departments', who: 'admin', thing: 'masters' },
  { key: 'designations', name: 'Designations', who: 'admin', thing: 'masters' },
];
const mayOpen = (who, role, ho) => role === 'self' ? false : who === 'all' || (who === 'admin' && (role === 'admin' || role === 'super')) || (who === 'ho' && (role === 'super' || ho === true));
module.exports = handler(async (req, res) => {
  let s = null, ho = false; try { s = await ses.read(req); if (s && s.role !== 'self' && s.role !== 'super') ho = await require('../lib/act_month').isHo(s); } catch (e) { ho = false; }
  // (20-11-2026) the HO HR is the Super Admin in HR; an HR Admin's / HR User's page of the HR Admin opens when "Site HR access" gives its thing
  try { if (s) s = await require('../lib/door').prepare(Object.assign({}, s)); } catch (e) { /* the list stays as the role says */ }
  const power = require('../lib/powers'), thingOk = p => !p.thing || !s || s.role === 'super' || power.has(s, p.thing);
  send(res, 200, { module: 'hr', name: 'HR', pages: PAGES.filter(p => !s || ((mayOpen(p.who, s.role, ho) || (p.thing && (s.role === 'user' || s.role === 'admin') && power.has(s, p.thing))) && thingOk(p) && PG.mayOpen(s, p.key))).map(p => ({ key: p.key, name: p.name })) });      // (19-11-2026) an HR User's pages
});
module.exports.PAGES = PAGES; module.exports.mayOpen = mayOpen;
