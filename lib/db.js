/* THE HR DATABASE – Supports both Cloudflare D1 (native, zero Supabase) and Supabase REST fallback.
 * When running in Cloudflare Workers with env.DB, all queries execute directly on Cloudflare D1. */
'use strict';
const { fail } = require('./http');
const { guard } = require('./preview');
const { executeD1 } = require('./d1');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const enc = v => encodeURIComponent(String(v === undefined || v === null ? '' : v));

function conf() {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, ''), key = String(process.env.SUPABASE_SECRET_KEY || '');
  return { url, key };
}

const NOT_SENT = /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT)$/;
const notSent = e => { const c = (e && e.cause) || e || {}, list = Array.isArray(c.errors) && c.errors.length ? c.errors : [c]; return list.every(x => NOT_SENT.test(String((x && x.code) || ''))); };

async function db(method, path, body, prefer) {
  // If Cloudflare D1 database binding is present, use it directly (Zero Supabase!)
  if (globalThis.__D1) {
    return executeD1(globalThis.__D1, method, path, body, prefer);
  }

  // Supabase fallback (for local development or if SUPABASE_URL is provided)
  const c = conf();
  if (!c.url || !c.key) {
    throw fail(500, 'Database not connected: D1 binding or SUPABASE_URL is required.', 'setup');
  }
  await guard(c);
  const write = method === 'POST' && !/merge-duplicates/.test(String(prefer || ''));
  let last = '';
  for (let i = 0; i < 3; i++) {
    let r;
    try {
      r = await fetch(c.url + '/rest/v1/' + path, {
        method,
        headers: Object.assign({ apikey: c.key, 'Content-Type': 'application/json' }, prefer ? { Prefer: prefer } : {}),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20000)
      });
    } catch (e) {
      last = String((e && e.message) || e);
      if (write && !notSent(e)) throw fail(503, 'No answer from the HR database – it may or may not have been saved: open the page again and look before you try again.', 'net');
      await sleep(300 * (i + 1));
      continue;
    }
    const t = await r.text();
    if (r.ok) return t ? JSON.parse(t) : null;
    last = r.status + ' ' + t.slice(0, 300);
    if (r.status === 503 || r.status === 429 || (!write && r.status >= 500)) { await sleep(400 * (i + 1)); continue; }
    if ((r.status === 404 || r.status === 400) && /PGRST205|42P01|Could not find the table/i.test(t)) throw fail(500, 'The HR database is not set up yet.', 'notinstalled');
    if (/23505|duplicate key/.test(t)) throw fail(409, 'This already exists.', 'duplicate');
    if (r.status === 401 || r.status === 403) throw fail(500, 'The HR database refused the key.', 'key');
    console.error('[hr db] ' + method + ' ' + String(path).split('?')[0] + ' → ' + last);
    const er = fail(500, 'The HR database could not do this – please try again.', 'db');
    er.detail = last;
    throw er;
  }
  throw fail(503, 'Could not reach the HR database – please try again in a moment.', 'net');
}

module.exports = { db, enc };
