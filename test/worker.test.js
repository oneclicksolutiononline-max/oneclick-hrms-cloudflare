// Test Cloudflare Worker router & adapter
'use strict';
const assert = require('node:assert');
const test = require('node:test');

test('worker/index.js exports fetch and scheduled handlers', async () => {
  const worker = require('../worker/index.js').default;
  assert.ok(typeof worker.fetch === 'function', 'has fetch handler');
  assert.ok(typeof worker.scheduled === 'function', 'has scheduled handler');
});
