'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { TableClient } = require('@azure/data-tables');
const handler = require('../warehouse-learning');
const { initial, score, schedule, update, greedy, train, select } = require('../warehouse-learning/learner');
const c = { n: 10, offline: 1, loop: 0, rule: 0, closed: -1, leg: 18 };
const headers = { origin: 'https://atlanta-robotics.org', 'content-type': 'application/json', 'x-aari-training': 'fleet-v1' };
const post = { method: 'POST', headers, body: { ...c, seed: 27 } };
const get = { method: 'GET', query: { profile: '10.1.0.0.-1.18' } };
const request = async req => {
  const ctx = {};
  await handler(ctx, req);
  return ctx.res;
};

test('terminal reward, future value, visit count and legal moves', () => {
  const { q } = initial();
  assert.equal(score(228, 10), -1.2);
  assert.ok(score(227, 9) < score(228, 10));
  update(c, q, () => 240);
  assert.equal(q['1:9:0'].value, 1);
  assert.equal(q['2:9:0'].value, 1 + 0.9 * 2);
  assert.deepEqual(greedy(c, q), [8, 7, 6]);
  update(c, q, () => 238);
  assert.equal(q['1:9:0'].visits, 2);
  assert.equal(q['1:9:0'].value, 0.9);
  for (const edge of [{ ...c, n: 2 }, { ...c, n: 16 }]) {
    const clean = {};
    update(edge, clean, n => { assert.ok(n >= 1 && n <= 15); return 240; });
    assert.ok(greedy(edge, clean).every(n => n >= 1 && n <= 15));
  }
});

test('independent evaluation orders, repeated seeds excluded and round ranges disjoint', () => {
  const a = schedule(0, 27, []), b = schedule(1, 27, [27]);
  assert.ok(a.train.includes(27) && !b.train.includes(27));
  assert.equal(new Set([...a.train, ...b.train, ...a.test, ...b.test]).size, 53);
  assert.ok(Math.max(...schedule(9999999, 999999, []).train) < Math.min(...a.test));
  assert.equal(a.test.length, 24);
});

test('outage policy learns on the real simulator, revalidates and continues after serialization', () => {
  const one = train(c, 27, initial());
  assert.equal(one.report.decision, 'promoted');
  assert.equal(one.report.baseline.passes, 8);
  assert.equal(one.report.selected.passes, 18);
  assert.equal(one.report.orders, 5760);
  assert.deepEqual(one.report.selected.plan, [10, 10, 10]);
  const two = train(c, 27, JSON.parse(JSON.stringify(one)));
  assert.equal(two.report.decision, 'retained');
  assert.equal(two.samples, 5);
  assert.deepEqual(one.report.shared, { shifts: 1, passes: 0, onTime: 217 });
  assert.deepEqual(two.report.shared, one.report.shared);
  assert.equal(two.q['3:9:1'].visits, 5);
  assert.notEqual(two.q['3:9:1'].value, one.q['3:9:1'].value);
  assert.notEqual(two.report.baseline.passes, one.report.baseline.passes);
});

test('a higher reward cannot override a drop in service and a regressed incumbent falls back', () => {
  const base = { points: 1, passes: 12, onTime: 5100 };
  const saved = { points: 2, passes: 14, onTime: 5200 };
  assert.equal(select(base, saved, { ...saved, points: 3, passes: 13 }), saved);
  assert.equal(select(base, saved, { ...saved, points: 3, onTime: 5199 }), saved);
  assert.equal(select(base, { ...saved, passes: 10 }, { ...saved, points: 0 }), base);
});

test('rejects arbitrary rewards, custom timing, tracking keys, malformed profiles and foreign writes', async () => {
  for (const patch of [{reward:99},{email:'x'},{n:0},{seed:0},{rule:'0'},{leg:20},{closed:6},{seed:1000000},{n:1}]) {
    assert.equal((await request({ ...post, body: { ...post.body, ...patch } })).status, 400);
  }
  assert.equal((await request({ ...get, query: { profile: '10.0.1' } })).status, 400);
  assert.equal((await request({ ...post, rawBody: ' '.repeat(513) })).status, 400);
  assert.equal((await request({ ...post, headers: { ...headers, origin: 'https://example.org' } })).status, 403);
  assert.equal((await request({ ...post, headers: {} })).status, 403);
  assert.equal((await request({ method: 'DELETE' })).status, 405);
});

test('server saves once, uses ETags, limits retries, and never returns private state or error details', async t => {
  let row, reject, created = false, clock = 1000000;
  const failure = statusCode => Object.assign(Error('private diagnostic'), { statusCode });
  const fake = {
    async getEntity(pk, rk) {
      if (reject === 503) throw failure(503);
      if (!row || row.partitionKey !== pk || row.rowKey !== rk) throw failure(404);
      return { ...row, etag: 'revision' };
    },
    async createTable() { created = true; },
    async createEntity(entity) { if (!created) throw failure(404); row = entity; },
    async updateEntity(entity, mode, opts) {
      assert.equal(opts.etag, 'revision');
      assert.equal(mode, 'Replace');
      if (reject) throw failure(reject);
      row = entity;
    }
  };
  process.env.AARI_WAREHOUSE_STORAGE_CONNECTION_STRING = 'test-placeholder';
  t.after(() => { delete process.env.AARI_WAREHOUSE_STORAGE_CONNECTION_STRING; });
  t.mock.method(Date, 'now', () => clock);
  t.mock.method(TableClient, 'fromConnectionString', (value, table) => {
    assert.equal(table, 'AARIWarehouseRL');
    return fake;
  });
  assert.equal((await request(get)).body.round, 0);
  assert.equal(created, false);
  const one = await request(post);
  assert.equal(one.status, 200);
  assert.equal((await request(post)).status, 429);
  assert.doesNotMatch(JSON.stringify(one.body), /seed|recent|visits|etag|placeholder|identifier/i);
  assert.equal((await request({ method: 'GET' })).body.round, 0);
  assert.deepEqual((await request(get)).body, one.body);
  clock += 3000;
  assert.equal((await request(post)).body.round, 2);
  clock += 3000;
  reject = 412;
  assert.equal((await request(post)).status, 409);
  assert.equal((await request(get)).body.round, 2);
  reject = 503;
  const offline = await request(get);
  assert.equal(offline.status, 503);
  assert.doesNotMatch(JSON.stringify(offline), /private|diagnostic|placeholder/);
});
