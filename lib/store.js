/* THE FILES of HR – Supports Cloudflare R2 storage (zero Supabase) and Supabase Storage fallback.
 * When running in Cloudflare Workers with env.HRMS_FILES, all files are stored and served via Cloudflare R2. */
'use strict';
const { fail } = require('./http');
const { guard } = require('./preview');

const BUCKET = 'hr-docs';
const SELFIES = 'hr-selfies';
const NOT_READY = 'The place of the employees\' papers is not set up yet.';

function conf() {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, ''), key = String(process.env.SUPABASE_SECRET_KEY || '');
  return { url, key };
}

async function storage(path, body) {
  const c = conf();
  await guard(c);
  let r;
  try {
    r = await fetch(c.url + '/storage/v1/' + path, {
      method: 'POST',
      headers: { apikey: c.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: AbortSignal.timeout(15000)
    });
  } catch (e) {
    throw fail(503, 'Could not reach the place of the papers – please try again in a moment.', 'net');
  }
  const t = await r.text();
  if (!r.ok) {
    if (/bucket not found/i.test(t)) throw fail(500, NOT_READY, 'notinstalled');
    throw fail(500, 'Papers: ' + r.status + ' ' + t.slice(0, 200));
  }
  let j;
  try { j = JSON.parse(t); } catch (e) { j = null; }
  return { c, j };
}

// Upload URL: where browser sends file (PUT)
async function uploadUrl(path, bucket) {
  const b = bucket || BUCKET;
  if (globalThis.__R2) {
    return `/api/storage/upload/${encodeURIComponent(b)}/${path}`;
  }
  const { c, j } = await storage('object/upload/sign/' + b + '/' + path, {});
  if (!j || !j.url) throw fail(500, 'Papers: no place was given for the file.');
  return c.url + '/storage/v1' + j.url;
}

// A link to one file that works for [seconds]; '' = file not there
async function link(path, seconds, bucket) {
  if (!path) return '';
  const b = bucket || BUCKET;
  if (globalThis.__R2) {
    return `/api/storage/file/${encodeURIComponent(b)}/${path}`;
  }
  const { c, j } = await storage('object/sign/' + b, { expiresIn: seconds || 300, paths: [path] });
  const x = Array.isArray(j) ? j[0] : null;
  return x && x.signedURL && !x.error ? c.url + '/storage/v1' + x.signedURL : '';
}

// Links to several files at once: { path: link }
async function links(paths, seconds, bucket) {
  if (!paths || !paths.length) return {};
  const b = bucket || BUCKET;
  if (globalThis.__R2) {
    const out = {};
    for (const p of paths) {
      if (p) out[p] = `/api/storage/file/${encodeURIComponent(b)}/${p}`;
    }
    return out;
  }
  const { c, j } = await storage('object/sign/' + b, { expiresIn: seconds || 300, paths: paths });
  const out = {};
  (Array.isArray(j) ? j : []).forEach((x, i) => {
    if (x && x.signedURL && !x.error) out[x.path || paths[i]] = c.url + '/storage/v1' + x.signedURL;
  });
  return out;
}

// Remove files from store
async function remove(paths, bucket) {
  paths = (paths || []).filter(Boolean).slice(0, 1000);
  if (!paths.length) return [];
  const b = bucket || BUCKET;
  if (globalThis.__R2) {
    const deleted = [];
    for (const p of paths) {
      try {
        await globalThis.__R2.delete(`${b}/${p}`);
        deleted.push(p);
      } catch (e) {
        console.error('[R2 delete error]', p, e);
      }
    }
    return deleted;
  }
  const c = conf();
  await guard(c);
  let r;
  try {
    r = await fetch(c.url + '/storage/v1/object/' + b, {
      method: 'DELETE',
      headers: { apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: paths }),
      signal: AbortSignal.timeout(30000)
    });
  } catch (e) {
    throw fail(503, 'Could not reach the place of the files – please try again in a moment.', 'net');
  }
  const t = await r.text();
  if (!r.ok) {
    console.error('[hr store] remove ' + r.status + ' ' + t.slice(0, 200));
    throw fail(500, 'The files could not be removed now – the job tries again next time.', 'store');
  }
  let j;
  try { j = JSON.parse(t); } catch (e) { j = []; }
  return (Array.isArray(j) ? j : []).map(x => x && x.name).filter(Boolean);
}

module.exports = { BUCKET, SELFIES, NOT_READY, uploadUrl, link, links, remove };
