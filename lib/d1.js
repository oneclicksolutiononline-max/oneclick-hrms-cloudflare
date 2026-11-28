'use strict';

/**
 * Cloudflare D1 Adapter for RCL ERP – HR module
 * Translates PostgREST query calls into native Cloudflare D1 SQLite operations.
 */

function parseFilter(col, opVal) {
  if (opVal.startsWith('eq.')) return { sql: `"${col}" = ?`, val: opVal.slice(3) };
  if (opVal.startsWith('neq.')) return { sql: `"${col}" != ?`, val: opVal.slice(4) };
  if (opVal.startsWith('lt.')) return { sql: `"${col}" < ?`, val: opVal.slice(3) };
  if (opVal.startsWith('lte.')) return { sql: `"${col}" <= ?`, val: opVal.slice(4) };
  if (opVal.startsWith('gt.')) return { sql: `"${col}" > ?`, val: opVal.slice(3) };
  if (opVal.startsWith('gte.')) return { sql: `"${col}" >= ?`, val: opVal.slice(4) };
  if (opVal === 'is.true') return { sql: `"${col}" = 1`, val: null };
  if (opVal === 'is.false') return { sql: `"${col}" = 0`, val: null };
  if (opVal === 'is.null') return { sql: `"${col}" IS NULL`, val: null };
  if (opVal === 'not.is.null') return { sql: `"${col}" IS NOT NULL`, val: null };
  if (opVal.startsWith('in.(') && opVal.endsWith(')')) {
    const rawItems = opVal.slice(4, -1).split(',').map(s => s.trim().replace(/^"(.*)"$/, '$1'));
    if (!rawItems.length) return { sql: '1=0', val: null };
    const placeholders = rawItems.map(() => '?').join(', ');
    return { sql: `"${col}" IN (${placeholders})`, val: rawItems, isArray: true };
  }
  return { sql: `"${col}" = ?`, val: opVal };
}

function parseOrFilter(expr) {
  const clean = expr.replace(/^\((.*)\)$/, '$1');
  const parts = clean.split(',');
  const subSqls = [];
  const vals = [];
  for (const part of parts) {
    const dot = part.indexOf('.');
    if (dot > 0) {
      const col = part.slice(0, dot);
      const opVal = part.slice(dot + 1);
      const f = parseFilter(col, opVal);
      subSqls.push(f.sql);
      if (f.val !== null) {
        if (f.isArray) vals.push(...f.val);
        else vals.push(f.val);
      }
    }
  }
  if (!subSqls.length) return null;
  return { sql: `(${subSqls.join(' OR ')})`, vals };
}

async function executeD1(d1, method, path, body, prefer) {
  const [table, queryString] = path.split('?');
  const params = new URLSearchParams(queryString || '');

  const whereClauses = [];
  const bindValues = [];
  let selectClause = '*';
  let orderClause = '';
  let limitClause = '';
  let onConflict = params.get('on_conflict');

  for (const [key, val] of params.entries()) {
    if (key === 'select') {
      const cols = val.split(',').map(c => {
        c = c.trim();
        if (c.includes(':') || c.includes('(')) return null;
        return `"${c}"`;
      }).filter(Boolean);
      selectClause = cols.length ? cols.join(', ') : '*';
    } else if (key === 'order') {
      const parts = val.split('.');
      const col = parts[0];
      const dir = parts[1] && parts[1].toLowerCase() === 'desc' ? 'DESC' : 'ASC';
      orderClause = `ORDER BY "${col}" ${dir}`;
    } else if (key === 'limit') {
      const num = parseInt(val, 10);
      if (!isNaN(num)) limitClause = `LIMIT ${num}`;
    } else if (key === 'on_conflict') {
      onConflict = val;
    } else if (key === 'or') {
      const orRes = parseOrFilter(val);
      if (orRes) {
        whereClauses.push(orRes.sql);
        bindValues.push(...orRes.vals);
      }
    } else {
      const f = parseFilter(key, val);
      whereClauses.push(f.sql);
      if (f.val !== null) {
        if (f.isArray) bindValues.push(...f.val);
        else bindValues.push(f.val);
      }
    }
  }

  const whereStr = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

  try {
    if (method === 'GET') {
      const sql = `SELECT ${selectClause} FROM "${table}" ${whereStr} ${orderClause} ${limitClause}`.trim();
      const res = await d1.prepare(sql).bind(...bindValues).all();
      return (res && res.results) || [];
    }

    if (method === 'POST') {
      const rows = Array.isArray(body) ? body : [body];
      if (!rows.length) return [];
      const results = [];

      for (const row of rows) {
        const keys = Object.keys(row);
        const colNames = keys.map(k => `"${k}"`).join(', ');
        const placeholders = keys.map(() => '?').join(', ');
        const vals = keys.map(k => {
          const v = row[k];
          if (v && typeof v === 'object') return JSON.stringify(v);
          if (typeof v === 'boolean') return v ? 1 : 0;
          return v;
        });

        let conflictClause = '';
        if (prefer && String(prefer).includes('merge-duplicates') && onConflict) {
          const conflictCols = onConflict.split(',').map(c => `"${c.trim()}"`).join(', ');
          const updateSets = keys.filter(k => !onConflict.includes(k)).map(k => `"${k}" = excluded."${k}"`).join(', ');
          conflictClause = updateSets ? `ON CONFLICT (${conflictCols}) DO UPDATE SET ${updateSets}` : `ON CONFLICT (${conflictCols}) DO NOTHING`;
        }

        const sql = `INSERT INTO "${table}" (${colNames}) VALUES (${placeholders}) ${conflictClause}`.trim();
        await d1.prepare(sql).bind(...vals).run();
        results.push(row);
      }
      return results;
    }

    if (method === 'PATCH') {
      const updates = [];
      const updateVals = [];
      for (const [k, v] of Object.entries(body || {})) {
        updates.push(`"${k}" = ?`);
        if (v && typeof v === 'object') updateVals.push(JSON.stringify(v));
        else if (typeof v === 'boolean') updateVals.push(v ? 1 : 0);
        else updateVals.push(v);
      }
      if (!updates.length) return [];

      const sql = `UPDATE "${table}" SET ${updates.join(', ')} ${whereStr}`.trim();
      await d1.prepare(sql).bind(...updateVals, ...bindValues).run();

      if (prefer && String(prefer).includes('representation')) {
        const selectSql = `SELECT * FROM "${table}" ${whereStr}`.trim();
        const res = await d1.prepare(selectSql).bind(...bindValues).all();
        return (res && res.results) || [];
      }
      return [];
    }

    if (method === 'DELETE') {
      const sql = `DELETE FROM "${table}" ${whereStr}`.trim();
      await d1.prepare(sql).bind(...bindValues).run();
      return [];
    }

    throw new Error('Unsupported method: ' + method);
  } catch (err) {
    const msg = String(err && (err.message || err));
    if (/UNIQUE constraint failed|duplicate key/i.test(msg)) {
      const e = new Error('This already exists.');
      e.code = 'duplicate';
      e.status = 409;
      throw e;
    }
    if (/no such table/i.test(msg)) {
      const e = new Error('Table not found: ' + table);
      e.code = 'notinstalled';
      e.status = 500;
      throw e;
    }
    console.error(`[D1 Error] ${method} ${path}:`, err);
    throw err;
  }
}

module.exports = { executeD1 };
