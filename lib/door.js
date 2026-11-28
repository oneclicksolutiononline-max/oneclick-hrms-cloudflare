/* THE SIGN-IN AS HR SEES IT, at each door (api/hr.js, api/face.js, api/me.js, api/menu.js) – 20-11-2026.
 *   The HO HR is the Super Admin in HR (asked: "super admin la jeje access aahet hr related te sagle ho hr la same astil"; his answers:
 *   he also makes / takes another HO HR and decides his own like the Super Admin): an HR Admin or HR User of the site whose e-mail is
 *   on the HO HR list works as the Super Admin – on the sites the Portal gave him HR (the Portal still decides who has HR where).
 *   s.ho = true and s.site_role = his role on the site keep who he is.
 *   Then what this site's HR Admin / HR User may do is read once for the request (lib/powers – "Site HR access"). */
'use strict';
const power = require('./powers');
async function prepare(s) {
  if (!s) return s;
  if ((s.role === 'admin' || s.role === 'user') && await require('./act_month').isHo(s)) { s.site_role = s.role; s.role = 'super'; s.ho = true; }
  await power.load(s);
  return s;
}
module.exports = { prepare };
