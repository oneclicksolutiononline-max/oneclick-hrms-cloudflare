/**
 * Cloudflare Worker Entrypoint & Native D1/R2 Adapter for RCL ERP – HR module
 *
 * Runs exclusively on Cloudflare:
 * - Database: Cloudflare D1 (env.DB)
 * - Storage: Cloudflare R2 (env.HRMS_FILES)
 * - Static Assets: Cloudflare Workers Assets (env.ASSETS)
 * - Crons: Cloudflare Scheduled Events
 */
'use strict';
globalThis.__dirname = '/';
globalThis.__filename = '/worker/index.js';
const { Readable } = require('node:stream');

// Lazy-loaded route map
const ROUTES = {
  '/menu.json': () => require('../api/menu'),
  '/api/menu': () => require('../api/menu'),
  '/api/me': () => require('../api/me'),
  '/api/sso': () => require('../api/sso'),
  '/api/logout': () => require('../api/logout'),
  '/api/hr': () => require('../api/hr'),
  '/api/onboard': () => require('../api/onboard'),
  '/api/jobs': () => require('../api/jobs'),
  '/api/wa-hook': () => require('../api/wa-hook'),
  '/api/backup-export': () => require('../api/backup-export'),
  '/api/falcon-employees': () => require('../api/falcon-employees'),
  '/api/mech-drivers': () => require('../api/mech-drivers'),
  '/api/face': () => require('../api/face'),
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Robots-Tag': 'noindex, nofollow',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org https://i.ibb.co; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'"
};

/**
 * Adapt a Cloudflare Web Request to Node.js (req, res) stream pattern
 */
async function adaptNodeHandler(handlerFn, request, env, ctx) {
  const url = new URL(request.url);
  const reqHeaders = {};
  for (const [k, v] of request.headers.entries()) {
    reqHeaders[k.toLowerCase()] = v;
  }

  let rawBody = null;
  let parsedBody = null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    try {
      rawBody = await request.text();
      if (rawBody) {
        try {
          parsedBody = JSON.parse(rawBody);
        } catch {
          parsedBody = rawBody;
        }
      }
    } catch {
      rawBody = null;
      parsedBody = null;
    }
  }

  const reqStream = Readable.from(rawBody ? [Buffer.from(rawBody)] : []);
  Object.assign(reqStream, {
    url: url.pathname + url.search,
    method: request.method,
    headers: reqHeaders,
    body: parsedBody,
    _rawBody: rawBody,
    setEncoding: () => reqStream,
    destroy: () => reqStream.destroy()
  });

  return new Promise(async (resolve, reject) => {
    let statusCode = 200;
    const resHeaders = new Headers();

    const res = {
      get statusCode() { return statusCode; },
      set statusCode(val) { statusCode = val; },
      setHeader(name, value) {
        if (name.toLowerCase() === 'set-cookie') {
          resHeaders.append(name, value);
        } else {
          resHeaders.set(name, value);
        }
      },
      getHeader(name) {
        return resHeaders.get(name);
      },
      end(data) {
        for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
          if (!resHeaders.has(k)) {
            resHeaders.set(k, v);
          }
        }
        const body = typeof data === 'string' ? data : (data ? Buffer.from(data) : '');
        resolve(new Response(body, {
          status: statusCode,
          headers: resHeaders
        }));
      }
    };

    try {
      await handlerFn(reqStream, res);
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Handle incoming HTTP requests
 */
async function handleRequest(request, env, ctx) {
  // Bind Cloudflare native services globally
  if (env && env.DB) {
    globalThis.__D1 = env.DB;
  }
  if (env && env.HRMS_FILES) {
    globalThis.__R2 = env.HRMS_FILES;
  }

  // Populate process.env from Cloudflare env
  if (env && typeof env === 'object') {
    for (const [k, v] of Object.entries(env)) {
      if (typeof v === 'string') {
        process.env[k] = v;
      }
    }
  }

  const url = new URL(request.url);
  const path = url.pathname;

  // 1. Cloudflare R2 Upload handler: PUT /api/storage/upload/:bucket/*
  if (path.startsWith('/api/storage/upload/') && request.method === 'PUT') {
    if (!env.HRMS_FILES) {
      return new Response(JSON.stringify({ error: 'R2 storage not configured' }), { status: 500 });
    }
    const remainder = decodeURIComponent(path.slice('/api/storage/upload/'.length));
    const firstSlash = remainder.indexOf('/');
    const bucket = firstSlash > 0 ? remainder.slice(0, firstSlash) : 'hr-docs';
    const filePath = firstSlash > 0 ? remainder.slice(firstSlash + 1) : remainder;
    const r2Key = `${bucket}/${filePath}`;

    const bodyBytes = await request.arrayBuffer();
    const contentType = request.headers.get('Content-Type') || 'application/octet-stream';
    await env.HRMS_FILES.put(r2Key, bodyBytes, {
      httpMetadata: { contentType },
      customMetadata: { uploaded_at: new Date().toISOString() }
    });

    return new Response(JSON.stringify({
      ok: true,
      path: filePath,
      key: r2Key,
      url: `/api/storage/file/${encodeURIComponent(bucket)}/${filePath}`
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS }
    });
  }

  // 2. Cloudflare R2 File Retrieval handler: GET /api/storage/file/:bucket/*
  if (path.startsWith('/api/storage/file/') && request.method === 'GET') {
    if (!env.HRMS_FILES) {
      return new Response('R2 storage not configured', { status: 500 });
    }
    const remainder = decodeURIComponent(path.slice('/api/storage/file/'.length));
    const firstSlash = remainder.indexOf('/');
    const bucket = firstSlash > 0 ? remainder.slice(0, firstSlash) : 'hr-docs';
    const filePath = firstSlash > 0 ? remainder.slice(firstSlash + 1) : remainder;
    const r2Key = `${bucket}/${filePath}`;

    const object = await env.HRMS_FILES.get(r2Key);
    if (!object) {
      return new Response('File not found', { status: 404, headers: SECURITY_HEADERS });
    }

    const headers = new Headers();
    if (object.httpMetadata && object.httpMetadata.contentType) {
      headers.set('Content-Type', object.httpMetadata.contentType);
    } else {
      headers.set('Content-Type', 'application/octet-stream');
    }
    headers.set('Cache-Control', 'public, max-age=3600');
    headers.set('ETag', object.httpEtag || `"${object.version || Date.now()}"`);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      headers.set(k, v);
    }

    return new Response(object.body, { headers });
  }

  // 3. Direct Cloudflare Login handler: POST /api/login
  if (path === '/api/login' && request.method === 'POST') {
    try {
      const body = await request.json();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '').trim();
      if (!email || !password) {
        return new Response(JSON.stringify({ error: 'Email and password are required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS }
        });
      }

      const pwdBytes = new TextEncoder().encode(password);
      const hashBuf = await crypto.subtle.digest('SHA-256', pwdBytes);
      const pwdHash = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

      let user = null;
      if (env.DB) {
        user = await env.DB.prepare(`
          SELECT u.*, r.name as role_name, o.code as site_code, o.name as site_name
          FROM users u
          LEFT JOIN roles r ON u.role_id = r.id
          LEFT JOIN organizations o ON u.organization_id = o.id
          WHERE lower(u.email) = ? AND u.status = 'ACTIVE'
        `).bind(email).first();
      }

      // If user not in users table, check hr_employees
      if (!user && env.DB) {
        const emp = await env.DB.prepare(`SELECT * FROM hr_employees WHERE lower(email) = ? AND status != 'left'`).bind(email).first();
        if (emp) {
          user = {
            id: emp.id,
            email: emp.email,
            password_hash: pwdHash,
            role_name: 'admin',
            site_code: emp.site || 'HO',
            site_name: emp.site || 'Head Office'
          };
        }
      }

      if (!user || (user.password_hash && user.password_hash !== pwdHash)) {
        return new Response(JSON.stringify({ error: 'Invalid email or password.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS }
        });
      }

      const sessionToken = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
      const tokenHashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sessionToken));
      const tokenHash = Array.from(new Uint8Array(tokenHashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

      const role = user.role_name === 'super' ? 'super' : (user.role_name || 'admin');
      const site = user.site_code || 'HO';
      const siteName = user.site_name || 'Head Office';
      const userName = user.email.split('@')[0].toUpperCase();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      if (env.DB) {
        await env.DB.prepare(`
          INSERT INTO sessions (id, user_id, email, name, role, organization_id, site, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(sessionToken, user.id, user.email, userName, role, user.organization_id || 'org_oneclick_01', site, expiresAt).run().catch(() => {});

        await env.DB.prepare(`
          INSERT INTO hr_sessions (id_hash, site, email, name, role, info, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).bind(tokenHash, site, user.email, userName, role, JSON.stringify({ siteName, sites: [{ code: site, name: siteName, role }] }), expiresAt).run().catch(() => {});
      }

      const cookie = `rcl_hr=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400; Secure`;
      return new Response(JSON.stringify({
        ok: true,
        token: sessionToken,
        user: { email: user.email, name: userName, role },
        site,
        siteName,
        sites: [{ code: site, name: siteName, role }]
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': cookie,
          ...SECURITY_HEADERS
        }
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: 'Server error: ' + err.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS }
      });
    }
  }

  // 4. API route loader
  const routeLoader = ROUTES[path];
  if (routeLoader) {
    if (path === '/api/face' && env && env.FACE_SERVICE_URL) {
      const targetUrl = new URL(env.FACE_SERVICE_URL);
      targetUrl.search = url.search;
      const proxyReq = new Request(targetUrl, request);
      return fetch(proxyReq);
    }

    try {
      const handlerFn = routeLoader();
      return await adaptNodeHandler(handlerFn, request, env, ctx);
    } catch (e) {
      console.error('[worker router error]', path, e);
      return new Response(JSON.stringify({ error: 'Server error: ' + (e.message || 'unknown') }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS }
      });
    }
  }

  // 4. Static Assets via Cloudflare Assets
  if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
    let assetRes = await env.ASSETS.fetch(request);
    const newHeaders = new Headers(assetRes.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      if (!newHeaders.has(k)) {
        newHeaders.set(k, v);
      }
    }
    if (path === '/' || path === '/index.html') {
      newHeaders.set('Cache-Control', 'no-cache');
    }
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers: newHeaders
    });
  }

  return new Response('Not found', { status: 404, headers: SECURITY_HEADERS });
}

export default {
  fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  },

  async scheduled(event, env, ctx) {
    const secret = env && (env.CRON_SECRET || env.HR_NOTIFY_SECRET);
    if (!secret) return;

    try {
      const req = new Request('https://localhost/api/jobs?job=retention', {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + secret }
      });
      await handleRequest(req, env, ctx);
    } catch (e) {
      console.error('[scheduled retention failed]', e);
    }
  }
};
