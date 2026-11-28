/* (22-11-2026, asked 21-11-2026 for the app stores' review: "je app approvel sathi lagel te deun taku ani apan aple safety cha pn
 * vichar kru") DEMO SITES – a site made only to show the app (the stores' reviewers sign in to it). HR keeps every site in ONE
 * database, and some lists are of EVERY site on purpose ("Our team", who can be a reporting person / an approver, where a person can
 * be transferred). A demo site is kept apart in both directions:
 *   · a person of a demo site sees only the people and sites of his own demo site – never a real person;
 *   · a person of a real site never sees a demo site or its made-up people.
 * And only for a demo site's own made-up employees two phone rules of attendance are not applied (lib/act_attend.js punch): a
 * reviewer's test phone has Developer Options ON, and each reviewer has another phone.
 *
 *   HR_DEMO_SITES   the codes of the demo sites, comma separated (e.g. DEMO) – set by him in Vercel. EMPTY (as today) = there is no
 *                   demo site and NOTHING changes for anybody. A code is A–Z 0–9, 1 to 12 letters; anything else is not taken. */
const CODE = /^[A-Z0-9]{1,12}$/;
const list = () => String(process.env.HR_DEMO_SITES || '').split(',').map(v => v.trim().toUpperCase()).filter(v => CODE.test(v));
const is = site => { const c = String(site || '').toUpperCase(); return !!c && list().indexOf(c) > -1; };
// the part of a query on a table with a column "site" (hr_employees, hr_places): what THIS sign-in may read across sites
const scope = s => { const l = list(); if (!l.length) return ''; return is(s && s.site) ? '&site=eq.' + encodeURIComponent(String(s.site).toUpperCase()) : '&site=not.in.(' + l.join(',') + ')'; };
// the same for rows already read: may this sign-in see a row of that site?
const sees = (s, site) => { const l = list(); if (!l.length) return true; return is(s && s.site) ? String(site || '').toUpperCase() === String(s.site).toUpperCase() : !is(site); };
module.exports = { list, is, scope, sees };
