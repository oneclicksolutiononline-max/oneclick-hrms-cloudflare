/* GET /api/jobs?job=… – THE TIMED JOBS of HR (18-11-2026, step 14). Called by Vercel's own timer (vercel.json → crons) on the live
 * deployment only, with "Authorization: Bearer <CRON_SECRET>" – a Vercel setting he adds; without it nothing runs. A Preview or the
 * beta copy runs no timed job.
 *   retention – the 90-day rule for punch photos (lib/retention.js), itself OFF until SELFIE_RETENTION_ENABLED=true.
 *   notify    – (step 17) HR's messages (lib/notify.js), itself OFF until HR_NOTIFY_ENABLED=true; called every 5 minutes by Supabase's
 *               own timer (sql/hr_step17b_timer.sql) – Vercel's own timer may run only once a day on the Hobby plan. */
'use strict';
const crypto = require('crypto');
const { handler, send } = require('../lib/http');
const RET = require('../lib/retention');

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
module.exports = handler(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, { error: 'Not allowed.' });
  const secret = String(process.env.CRON_SECRET || ''), job = new URL(req.url, 'http://x').searchParams.get('job'), sent = String(req.headers.authorization || '');
  /* (21-11-2026, asked: "adhi je aahe te edit nko karayla" – he does not know the CRON_SECRET of today and will not change it) THE
   * MESSAGES' TIMER MAY HAVE ITS OWN WORD: HR_NOTIFY_SECRET (a new Vercel setting, 16 letters or more) opens ONLY job=notify – the
   * timer of Supabase (sql/hr_step17b_timer.sql, Vault "hr_cron_secret") is given that word. CRON_SECRET opens every job, as before. */
  const own = String(process.env.HR_NOTIFY_SECRET || '');
  const ok = (secret.length >= 16 && same(sent, 'Bearer ' + secret)) || (job === 'notify' && own.length >= 16 && same(sent, 'Bearer ' + own));
  if (!ok) return send(res, 401, { error: 'Not allowed.' });
  // (21-11-2026, step 21) with the nightly job: a transfer for some days whose last day is over – he is his old site's again
  if (job === 'retention') return send(res, 200, Object.assign({ ok: true }, await RET.run(), { transfers: await require('../lib/act_team').returnDue().catch(() => ({ back: 0 })) }));
  // (18-11-2026, step 17) the messages: the shift reminders due, the daily ones, everything due sent – every 5 minutes (sql/hr_step17b_timer.sql)
  if (job === 'notify') return send(res, 200, Object.assign({ ok: true }, await require('../lib/notify').run()));
  send(res, 400, { error: 'Unknown job.' });
});
