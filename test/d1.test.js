// Test Cloudflare D1 Adapter
'use strict';
const assert = require('node:assert');
const test = require('node:test');
const { executeD1 } = require('../lib/d1');

test('D1 adapter: translates GET queries correctly', async () => {
  const calls = [];
  const mockD1 = {
    prepare(sql) {
      return {
        bind(...args) {
          calls.push({ sql, args });
          return {
            async all() {
              return { results: [{ id: '1', code: 'EMP001', name: 'Test' }] };
            }
          };
        }
      };
    }
  };

  const res = await executeD1(mockD1, 'GET', 'hr_employees?select=id,code,name&site=eq.S1&order=id.desc&limit=10');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].sql, 'SELECT "id", "code", "name" FROM "hr_employees" WHERE "site" = ? ORDER BY "id" DESC LIMIT 10');
  assert.deepStrictEqual(calls[0].args, ['S1']);
  assert.deepStrictEqual(res, [{ id: '1', code: 'EMP001', name: 'Test' }]);
});

test('D1 adapter: handles POST queries', async () => {
  const calls = [];
  const mockD1 = {
    prepare(sql) {
      return {
        bind(...args) {
          calls.push({ sql, args });
          return {
            async run() {
              return { success: true };
            }
          };
        }
      };
    }
  };

  await executeD1(mockD1, 'POST', 'hr_tickets', [{ jti: 'token123', expires_at: '2026-11-28T12:00:00Z' }]);
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].sql, 'INSERT INTO "hr_tickets" ("jti", "expires_at") VALUES (?, ?)');
  assert.deepStrictEqual(calls[0].args, ['token123', '2026-11-28T12:00:00Z']);
});

test('D1 adapter: handles PATCH queries', async () => {
  const calls = [];
  const mockD1 = {
    prepare(sql) {
      return {
        bind(...args) {
          calls.push({ sql, args });
          return {
            async run() {
              return { success: true };
            }
          };
        }
      };
    }
  };

  await executeD1(mockD1, 'PATCH', 'hr_employees?id=eq.emp_1', { status: 'active' });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].sql, 'UPDATE "hr_employees" SET "status" = ? WHERE "id" = ?');
  assert.deepStrictEqual(calls[0].args, ['active', 'emp_1']);
});

test('D1 adapter: handles DELETE queries', async () => {
  const calls = [];
  const mockD1 = {
    prepare(sql) {
      return {
        bind(...args) {
          calls.push({ sql, args });
          return {
            async run() {
              return { success: true };
            }
          };
        }
      };
    }
  };

  await executeD1(mockD1, 'DELETE', 'hr_sessions?id_hash=eq.hash_123');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].sql, 'DELETE FROM "hr_sessions" WHERE "id_hash" = ?');
  assert.deepStrictEqual(calls[0].args, ['hash_123']);
});
