'use strict';

const { TableClient } = require('@azure/data-tables');
const { initial, train } = require('./learner');
const table = 'AARIWarehouseRL';
const partitionKey = 'fleetV1';
const defaults = { n: 10, offline: 0, loop: 0, rule: 0, closed: -1, leg: 18 };
const keys = Object.keys(defaults);
const interval = 2000;
let nextWrite = 0;

function valid(c) {
  return c && keys.every(k => Number.isInteger(c[k])) &&
    [0, 1].includes(c.offline) && c.n > c.offline && c.n <= 16 &&
    [0, 1].includes(c.loop) && [0, 1].includes(c.rule) &&
    c.closed >= -1 && c.closed <= 5 && [18, 19].includes(c.leg);
}
const profile = c => keys.map(k => c[k]).join('.');
function parseProfile(value) {
  if (value === undefined) return defaults;
  if (typeof value !== 'string' || value.length > 18) return null;
  const parts = value.split('.');
  const c = Object.fromEntries(keys.map((k, i) => [k, Number(parts[i])]));
  return valid(c) && profile(c) === value ? c : null;
}

function allowed(req) {
  const h = req.headers || {};
  const fromSite = ['https://atlanta-robotics.org', 'https://www.atlanta-robotics.org'].includes(h.origin);
  return fromSite && (!h['sec-fetch-site'] || h['sec-fetch-site'] === 'same-origin') &&
    h['x-aari-training'] === 'fleet-v1' && /^application\/json(?:\s*;|$)/i.test(h['content-type'] || '');
}

async function read(client, rowKey) {
  try {
    return await client.getEntity(partitionKey, rowKey);
  } catch (e) {
    if (e.statusCode === 404) return null;
    throw e;
  }
}

async function create(client, row) {
  try {
    await client.createEntity(row);
  } catch (e) {
    if (e.statusCode !== 404) throw e;
    await client.createTable();
    await client.createEntity(row);
  }
}

module.exports = async function warehouseLearning(context, req) {
  const reply = (status, body, extra = {}) => {
    context.res = { status, headers: {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', ...extra
    }, body };
  };
  const busy = () => reply(429, { error: 'busy' }, { 'Retry-After': '2' });
  if (process.env.AZURE_FRONT_DOOR_ID && req.headers?.['x-azure-fdid'] !== process.env.AZURE_FRONT_DOOR_ID) {
    return reply(403, { error: 'origin' });
  }
  const write = req.method === 'POST';
  if (!write && req.method !== 'GET') return reply(405, { error: 'method' });
  let c;
  if (write) {
    if (!allowed(req)) return reply(403, { error: 'origin' });
    const b = req.body;
    if (Number(req.headers['content-length']) > 512 || (req.rawBody?.length || 0) > 512 ||
        !valid(b) || Object.keys(b).length !== keys.length + 1 ||
        !Number.isInteger(b.seed) || b.seed < 1 || b.seed > 999999) {
      return reply(400, { error: 'scenario' });
    }
    if (Date.now() < nextWrite) return busy();
    nextWrite = Date.now() + interval;
    c = Object.fromEntries(keys.map(k => [k, b[k]]));
  } else {
    c = parseProfile(req.query?.profile);
    if (!c) return reply(400, { error: 'scenario' });
  }

  const connection = process.env.AARI_WAREHOUSE_STORAGE_CONNECTION_STRING ||
    process.env.AARI_IMPACT_STORAGE_CONNECTION_STRING;
  if (!connection) return reply(503, { error: 'unconfigured' });
  const rowKey = profile(c);
  try {
    const client = TableClient.fromConnectionString(connection, table, { retryOptions: { maxRetries: 1 } });
    const saved = await read(client, rowKey);
    const model = saved ? JSON.parse(saved.state) : initial();
    if (write) {
      if (saved && Date.now() - saved.updated < interval) return busy();
      if (model.round >= 10000000) return reply(503, { error: 'version' });
      train(c, req.body.seed, model);
      const row = { partitionKey, rowKey, updated: Date.now(), state: JSON.stringify(model) };
      if (saved) {
        if (!saved.etag) throw Error('Missing version');
        await client.updateEntity(row, 'Replace', { etag: saved.etag });
      } else {
        await create(client, row);
      }
    }
    // No submitted order seeds, Q table, credentials or client metadata in the public report.
    reply(200, { version: partitionKey, profile: rowKey, round: model.round,
      samples: model.samples, report: model.report });
  } catch (err) {
    if ([409, 412].includes(err.statusCode)) return reply(409, { error: 'conflict' });
    context.log?.error?.('Warehouse model storage unavailable', Number(err.statusCode) || 0);
    reply(503, { error: 'storage' });
  }
};
