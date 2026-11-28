/* THE DOCUMENTS GATE (20-11-2026, his decision: "jy user ni documents upload keleli nastil tyana compulsory aahe document upload
 * krne … app open krel direct document upload screen yeil … adhar card pan card bank details driving lience ani eduction documents
 * he sagle upload zale ek ek ki mg submit hoil … nantr app jr upload zalel asel tr ti screen nahi yenar … sobat anek documents pn
 * upload krta yetil upload kelel edit delet krta yetil"; and, on which may be skipped: "compulsory sagle aahe pn ekhade nasel tr not
 * available krta yeil but adhar card and bank la not available nasel").
 *   The app shows this BEFORE anything else when a person's required papers are not done, and the whole app waits until he submits.
 *   FIVE papers – Aadhaar, PAN, Bank, Driving licence, Education. Aadhaar and Bank MUST be uploaded; PAN / Licence / Education may be
 *   marked "Not available" (himself, with a reason). Done is worked out live from his papers and his "not available" marks – no new
 *   table, no new SQL: a paper counts when it is attached and not rejected; a rejected paper has to be done again (the gate returns).
 *   The files land in his own "My documents" (the HR office sees them in "Papers to verify"); "Not available" is seen there too.
 * Only ever the employee the sign-in is (me) – never an id from the phone. */
'use strict';
const { fail } = require('./http');
const { db } = require('./db');
const { audit } = require('./audit');
const R = require('./rules');
const { me } = require('./act_attend');

// the five, in order; na = may be marked "Not available" (Aadhaar and Bank never)
const GATE = [
  { key: 'aadhaar', na: false }, { key: 'pan', na: true }, { key: 'bank_passbook', na: false },
  { key: 'licence', na: true }, { key: 'education', na: true },
];
const KEYS = GATE.map(g => g.key);
const NA_OK = GATE.filter(g => g.na).map(g => g.key);   // pan, licence, education
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const notReady = e => (e && (e.code === 'notinstalled' || e.status === 500)); // step 15 (papers) not set up: the gate never blocks

module.exports = () => {
  const ACT = {
    /* the gate's state for the person the sign-in is: each of the five – uploaded / not available / to do (a rejected one is to do
     * again); whether the whole app waits (required) and whether Submit may be pressed (every one done). A person who is not an
     * employee, or a site where the papers are not set up yet, never waits. */
    async myGate(s) {
      const emp = await me(s).catch(() => null);      // a person who is not an employee (the Super Admin, say) never waits
      if (!emp) return { ready: true, is_employee: false, required: false, docs: [] };
      let docs, na;
      try {
        [docs, na] = await Promise.all([
          db('GET', 'hr_employee_docs?select=id,kind,title,mime,status,expires_on,created_at&employee_id=eq.' + emp.id + '&active=is.true&kind=in.(' + KEYS.join(',') + ')&order=created_at.asc'),
          db('GET', 'hr_doc_na?select=kind,reason&employee_id=eq.' + emp.id + '&active=is.true&kind=in.(' + NA_OK.join(',') + ')'),
        ]);
      } catch (e) {
        if (notReady(e)) return { ready: false, is_employee: true, required: false, docs: [] };
        throw e;
      }
      const naBy = {};
      (na || []).forEach(n => { naBy[n.kind] = n.reason || ''; });
      const list = GATE.map(g => {
        const mine = (docs || []).filter(d => d.kind === g.key);
        const good = mine.filter(d => d.status !== 'rejected');
        const hasNa = g.na && Object.prototype.hasOwnProperty.call(naBy, g.key);
        const state = good.length ? 'uploaded' : hasNa ? 'na' : mine.length ? 'rejected' : 'pending';
        return {
          key: g.key, name: (R.docKind(g.key) || {}).name || g.key, allow_na: g.na, state: state, na_reason: hasNa ? naBy[g.key] : '',
          files: good.map(d => ({ id: d.id, mime: d.mime, title: d.title || '', status: d.status, created_at: d.created_at })),
          rejected: mine.filter(d => d.status === 'rejected').map(d => ({ id: d.id, mime: d.mime })),
        };
      });
      const done = list.every(x => x.state === 'uploaded' || x.state === 'na');
      return { ready: true, is_employee: true, required: !done, done: done, submit_ready: done, docs: list };
    },

    /* "I don't have this" for PAN / Driving licence / Education (never Aadhaar / Bank); na:false takes it back (he will upload it). */
    async myDocNa(s, x) {
      const emp = await me(s), k = R.docKind(x.kind);
      if (!k || NA_OK.indexOf(k.key) < 0) throw fail(400, 'This paper must be uploaded – it cannot be marked "Not available".', 'kind');
      const na = x.na !== false, reason = R.str(x.reason, 200);
      if (na) {
        const have = (await db('GET', 'hr_employee_docs?select=id&employee_id=eq.' + emp.id + '&kind=eq.' + k.key + '&active=is.true&status=neq.rejected&limit=1')) || [];
        if (have.length) throw fail(400, 'You have this paper attached – remove it first if "Not available" is right.', 'have');
        await db('POST', 'hr_doc_na?on_conflict=employee_id,kind', [{ employee_id: emp.id, kind: k.key, reason: reason || 'Not available (said by the employee)', by: s.email, at: new Date().toISOString(), active: true }], 'resolution=merge-duplicates,return=minimal');
        await db('POST', 'hr_doc_events', [{ employee_id: emp.id, site: emp.site, kind: k.key, event: 'not_applicable', note: 'Said by the employee: ' + (reason || ''), by: s.email }], 'return=minimal');
      } else {
        await db('PATCH', 'hr_doc_na?employee_id=eq.' + emp.id + '&kind=eq.' + k.key, { active: false }, 'return=minimal');
        await db('POST', 'hr_doc_events', [{ employee_id: emp.id, site: emp.site, kind: k.key, event: 'applicable', note: 'The employee will upload it', by: s.email }], 'return=minimal');
      }
      require('./docrule').forget(emp.id);
      await audit(emp.site, s.email, na ? 'Paper marked not available (by the employee)' : 'Paper to be uploaded (by the employee)', emp.code, { kind: k.key, self: true });
      return { ok: true };
    },

    /* the employee removes a paper of his own: it leaves his list (and stays in the record – who, when); he attaches a new one in its
     * place when he wants. (21-11-2026, his decision: nothing waits to be verified any more – also a paper that was verified before.) */
    async myDocDelete(s, x) {
      const emp = await me(s), doc = String(x.doc || '').toLowerCase();
      if (!UUID.test(doc)) throw fail(404, 'This paper was not found.', 'notfound');
      const d = ((await db('GET', 'hr_employee_docs?select=id,kind,status,active&id=eq.' + doc + '&employee_id=eq.' + emp.id)) || [])[0];
      if (!d || !d.active) throw fail(404, 'This paper was not found.', 'notfound');
      await db('PATCH', 'hr_employee_docs?id=eq.' + d.id + '&employee_id=eq.' + emp.id, { active: false, removed_by: s.email, removed_at: new Date().toISOString(), removed_reason: 'Removed by the employee himself' }, 'return=minimal');
      require('./docrule').forget(emp.id);
      await audit(emp.site, s.email, 'Paper removed (by the employee)', emp.code, { kind: d.kind, doc: d.id, self: true });
      return { ok: true };
    },
  };
  return { ACT, SELF: Object.keys(ACT) };
};
