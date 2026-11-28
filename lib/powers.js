/* WHAT THE HR OF A SITE MAY DO – "Site HR access" (Rule Book).
 *   (12-11-2026: "admin limited power super admin super power super admin, admin la power deu shakel") the HR Admin's powers;
 *   (20-11-2026, asked: "super admin la jeje access aahet hr related te sagle ho hr la same astil ani ho hr or super admin site hr la
 *   konte access deyche he detail madhe deu shaktil … pratek gostich access deycha ki nahi he tharwta ala pahije"; his answers: per
 *   site and role, the Portal keeps the HR User's pages) EVERY THING, for the HR Admin AND the HR User of each site.
 * The Super Admin and the HO HR (lib/door.js – the HO HR is the Super Admin in HR) do everything and give or take each thing.
 * A thing not set = as it was before this page: its default for the role below (a thing split out of an older one – "from" – follows
 * that older one until it is set by itself). "My HR" never has any.
 * Kept in hr_admin_powers (site, power, allowed) – the HR Admin's under the thing's key as before, the HR User's under "user.<key>".
 * No database step. The HO HR's / Super Admin's own things (payroll, approving a salary / bank change / the month, company policies,
 * making the Rule Book's policies, the seven-day rule, days gone, who is HO HR, this access) are never given to a site's HR. */
'use strict';
const { fail } = require('./http');
const { db, enc } = require('./db');
// [key, group, name, HR Admin's default, HR User's default, from] – the defaults are what each role could do before (20-11-2026)
const LIST = [
  ['emp_add', 'Employees', 'Add an employee', 1, 1],
  ['emp_edit', 'Employees', 'Change an employee (details, profile, insurance, e-mail check)', 1, 1],
  ['emp_import', 'Employees', 'Import employees from Excel', 1, 1],
  ['emp_private', 'Employees', 'Bank and private details', 1, 1],
  ['doc_upload', 'Employees', 'Upload papers', 1, 1],
  ['emp_reporting', 'Employees', 'Reporting manager', 1, 1],
  ['emp_exit', 'Employees', 'Relieve an employee (exit)', 1, 0],
  ['emp_transfer', 'Employees', 'Transfer to another site', 1, 0],
  ['emp_delete', 'Employees', 'Delete an employee added by mistake', 1, 0],
  ['emp_activate', 'Employees', 'Make an employee active', 1, 0],
  ['doc_remove', 'Employees', 'Remove a paper', 1, 0],
  ['secret', 'Employees', 'See full Aadhaar / PAN, pay and restricted details, pay papers', 1, 0],
  ['ins_verify', 'Employees', 'Verify medical insurance', 1, 0],
  ['face_reset', 'Employees', 'Reset a registered face', 1, 0],
  ['photo_hold', 'Employees', 'Keep / release punch photos', 1, 0],
  ['signin_link', 'Employees', 'Link employees to their sign-in', 1, 0],
  ['signin', 'Employees', 'Give a sign-in to every employee at once', 0, 0],
  ['salary_see', 'Employees', 'See an employee\'s salary', 1, 0],
  ['salary', 'Employees', 'Propose an employee\'s salary', 1, 0],
  ['join_link', 'Joining', 'Make, send again or cancel a joining link', 1, 1],
  ['join_approve', 'Joining', 'Approve a new joiner', 1, 0],
  ['doc_verify', 'Papers to verify', 'Verify papers', 1, 0],
  ['doc_override', 'Papers to verify', 'Let a person in before his papers are there', 1, 0],
  ['review', 'Attendance', 'Decide doubtful punches', 1, 0],
  ['places', 'Attendance', 'Work places and projects', 1, 0],
  ['phones', 'Attendance', 'Release a phone', 1, 0],
  // (20-11-2026, step 20) location tracking – on for everybody between IN and OUT; who sees it and who switches it off for a person.
  // (20-11-2026, his decision: "location tracking feature site hr admin/user la distey he nahi disle pahije … mg mi te edit kru shaku")
  // OFF for a site's HR Admin AND HR User by default – only the HO HR / Super Admin see it, and they give it here per site when they want.
  ['track_see', 'Attendance', 'Location tracking: see Live and a person\'s day', 0, 0],
  ['track_set', 'Attendance', 'Location tracking: switch off for a person / for dates', 0, 0],
  ['manual', 'Muster', 'Manual entry (a day without a punch)', 1, 0],
  ['correct', 'Muster', 'Correct a day that has punches', 1, 0],
  ['att_bulk', 'Muster', 'Bulk correction (Excel)', 1, 0],
  ['regularize', 'Requests', 'Decide requests (regularization)', 1, 0],
  ['leave_decide', 'Leave', 'Decide leave', 1, 0, 'regularize'],
  ['leave_edit', 'Leave', 'Change or delete a leave', 1, 0, 'regularize'],
  ['leave_adjust', 'Leave', 'Add / take leave days, make the balance 0', 1, 0, 'regularize'],
  ['ask_extra', 'Approvals', 'Ask overtime, comp-off, extra leave, opening balance', 1, 0],
  ['ask_cancel', 'Approvals', 'Take back a waiting request of another person', 1, 0],
  ['shifts', 'Rule Book', 'Shifts, holidays and the rules', 1, 0],
  ['policy_give', 'Rule Book', 'Give a policy to people, a weekly off day', 1, 0],
  ['masters', 'Organization', 'Departments and designations', 1, 0],
  ['lists', 'Organization', 'Lists and what is compulsory', 1, 0],
  ['notices', 'Organization', 'Reminder settings, send again, cancel', 1, 0],
  ['month', 'Month, reports, AI', 'Verify the month\'s attendance', 1, 0],
  ['reports_admin', 'Month, reports, AI', 'The HR Admin\'s reports (manual entries, phones)', 1, 0],
  ['ai_read', 'Month, reports, AI', 'Read a paper with AI', 1, 0],
];
const THINGS = LIST.map(t => ({ key: t[0], group: t[1], name: t[2], admin: !!t[3], user: !!t[4], from: t[5] || '' }));
const BY = {}; THINGS.forEach(t => { BY[t.key] = t; });
const KEYS = THINGS.map(t => t.key);
// (before 20-11-2026 the page showed these ten as "HR Admin's powers"; their meaning is unchanged)
const POWERS = ['places', 'phones', 'review', 'shifts', 'manual', 'correct', 'regularize', 'month', 'salary', 'signin'].map(k => ({ key: k, name: BY[k].name, off: !BY[k].admin }));
// what the HO HR and the Super Admin keep for themselves – shown on the page, never given to a site's HR
const HO_ONLY = ['Payroll', 'Approve a salary', 'Approve a bank change', 'Approve, return or open again a month', 'Company policies',
  'Make or change a Rule Book policy', 'The seven-day papers rule', 'Rules and policies for days already gone', 'A day more than 60 days back',
  'Who is HO HR', 'This access page'];
const rowKey = (role, key) => (role === 'user' ? 'user.' : '') + key;

async function rowsOf(site) {
  try { return (await db('GET', 'hr_admin_powers?select=power,allowed,set_by,set_at&site=eq.' + enc(site))) || []; }
  catch (e) { if (e && e.code === 'notinstalled') return []; throw e; }
}
// { key: true / false } of one role ('admin' / 'user') on a site: what is set, else the default (a "from" thing: its older one's)
function resolve(rows, role) {
  const set = {}; rows.forEach(r => { set[r.power] = !!r.allowed; });
  const out = {}, val = k => { const rk = rowKey(role, k); if (Object.prototype.hasOwnProperty.call(set, rk)) return set[rk]; const t = BY[k]; return t.from ? val(t.from) : t[role]; };
  THINGS.forEach(t => { out[t.key] = val(t.key); });
  return out;
}
async function map(site, role) { return resolve(await rowsOf(site), role === 'user' ? 'user' : 'admin'); }
/* (21-11-2026, his decision: every access is given in the PORTAL – Users & Access → the person → Pages → HR –, as Mechanical's; nothing
 * of it is decided in the Rule Book any more) THE SIGN-IN CARRIES WHAT THIS PERSON MAY DO: the Portal wrote into his ticket the things
 * given to HIM on this site (lib/portal.js – acc, can). Then exactly those are his – a thing not named is not – whoever he is: an HR
 * Admin or an HR User. Only a sign-in of a Portal of before (no "acc") is still read from hr_admin_powers, as before. */
const portal = s => !!(s && s.info && s.info.acc === true);
function given(s) {
  if (!portal(s) || (s.role !== 'admin' && s.role !== 'user')) return null;
  const list = Array.isArray(s.info.can) ? s.info.can : [], out = {}; THINGS.forEach(t => { out[t.key] = list.indexOf(t.key) > -1; });
  return out;
}
// the HR Admin's of a site (as before – the page and the older checks call it)
async function of(site) { return map(site, 'admin'); }
// both roles with who set each thing last (the page "Site HR access")
async function both(site) {
  const rows = await rowsOf(site), who = {}; rows.forEach(r => { who[r.power] = { by: r.set_by, at: r.set_at }; });
  return { admin: resolve(rows, 'admin'), user: resolve(rows, 'user'), set: who };
}
// the sign-in's own things on his site: read once for the request by the door (lib/door.js – kept on it); otherwise read now
async function mine(s) {
  if (s.role !== 'admin' && s.role !== 'user') return null;
  if (s.canDoor && s.can && s.canSite === s.site) return s.can;
  return given(s) || map(s.site, s.role);
}
async function load(s) { if (s.role === 'admin' || s.role === 'user') { s.can = given(s) || await map(s.site, s.role); s.canSite = s.site; s.canDoor = true; } return s; }
// may he? – at once, from what the door read (without the door: what the role could do before)
function has(s, key) {
  if (!s) return false; if (s.role === 'super') return true; if (s.role !== 'admin' && s.role !== 'user') return false;
  if (s.canDoor && s.can && s.canSite === s.site) return !!s.can[key];
  const g = given(s); if (g) return !!g[key];
  const t = BY[key]; return !!(t && (t.from ? BY[t.from][s.role] : t[s.role]));
}
async function need(s, key, before) {      // before: the words said before 20-11-2026 when the role never had it
  const t = BY[key]; if (!t) throw new Error('unknown power ' + key);
  if (s.role === 'super') return;
  if (s.role !== 'admin' && s.role !== 'user') throw fail(403, before || 'Only the HR Admin or the Super Admin can do this.', 'role');
  if ((await mine(s))[key]) return;
  if (portal(s)) throw fail(403, 'You have not been given this in the Portal (' + t.name + '). The Super Admin gives it: Portal → Users & Access → your name → Pages → HR.', 'power');
  // refused: as before for what the role never had (the same words); a thing the HO HR / Super Admin took or did not give – said so
  const rows = s.role === 'user' ? await rowsOf(s.site) : null, setForUser = rows && rows.some(r => r.power === rowKey('user', key) || (t.from && r.power === rowKey('user', t.from)));
  if (s.role === 'user' && !setForUser) throw fail(403, before || 'Only the HR Admin or the Super Admin can do this.', 'role');
  throw fail(403, 'The Super Admin or the HO HR has not given the ' + (s.role === 'user' ? 'HR User' : 'HR Admin') + ' this power on this site (' + t.name + ').', 'power');
}
module.exports = { THINGS, KEYS, POWERS, HO_ONLY, rowKey, of, map, both, mine, load, has, need, portal, given };
