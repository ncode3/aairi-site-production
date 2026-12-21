'use strict';

const fs = require('node:fs');
const path = require('node:path');
// Source checkout for tests, identical staged copy inside the Azure Functions package.
const source = path.join(__dirname, '../../assets/warehouse/engine.js');
const Lab = require(fs.existsSync(source) ? source : './engine.js');

const HORIZON = 3;
const TEST_SHIFTS = 24;
const GAMMA = 0.9;
const moves = [0, -1, 1]; // Break ties by keeping the current fleet.
const start = c => c.n - c.offline;
const fixed = c => Array(HORIZON).fill(start(c));
const actions = (c, n) => moves.filter(a => n + a >= 1 && n + a <= 16 - c.offline);
const key = (h, n, a) => [h, n, a].join(':');
const score = (ok, n) => (ok >= 228 ? 10 : 0) - n - (240 - ok) / 10;

function initial() {
  return { round: 0, samples: 0, recent: [], q: {}, shared: { shifts: 0, passes: 0, onTime: 0 }, report: null };
}

function schedule(round, seed, recent) {
  // Browser seeds stop at 999999. Training and evaluation ranges never overlap.
  const train = [1000000 + 2 * round, 1000001 + 2 * round];
  if (!recent.includes(seed)) train.unshift(seed);
  const test = Array.from({ length: TEST_SHIFTS }, (_, i) => 1000000000 + round * TEST_SHIFTS + i);
  return { train, test };
}

function simulate(c, seed) {
  const plan = Lab.build({ ...Lab.def, closed: c.closed, leg: c.leg, seed }, c.loop, Lab.manifest(seed));
  const results = new Map();
  return n => {
    if (!results.has(n)) results.set(n, Lab.run(plan, n, c.rule).ok);
    return results.get(n);
  };
}

function best(c, q, h, n) {
  let value = -Infinity;
  let move = 0;
  for (const a of actions(c, n)) {
    const v = q[key(h, n, a)]?.value ?? 0;
    if (v > value) { value = v; move = a; }
  }
  return { move, value };
}

function update(c, q, outcomes) {
  // Backwards through remaining shifts, sample each reachable state and legal action.
  // The simulator supplies the outcome for each possible next fleet on identical orders.
  const n0 = start(c);
  for (let h = 1; h <= HORIZON; h++) {
    const radius = HORIZON - h;
    for (let n = Math.max(1, n0 - radius); n <= Math.min(16 - c.offline, n0 + radius); n++) {
      for (const a of actions(c, n)) {
        const next = n + a;
        const reward = score(outcomes(next), next);
        const future = h === 1 ? 0 : best(c, q, h - 1, next).value;
        const cell = q[key(h, n, a)] ??= { visits: 0, value: 0 };
        cell.visits++;
        cell.value += (reward + GAMMA * future - cell.value) / cell.visits;
      }
    }
  }
}

function greedy(c, q) {
  const plan = [];
  let n = start(c);
  for (let h = HORIZON; h > 0; h--) {
    n += best(c, q, h, n).move;
    plan.push(n);
  }
  return plan;
}

function evaluate(c, seeds, plans) {
  const rows = plans.map(plan => ({ plan, passes: 0, onTime: 0, points: 0 }));
  for (const [i, seed] of seeds.entries()) {
    const outcome = simulate(c, seed);
    const step = i % HORIZON;
    for (const row of rows) {
      const n = row.plan[step];
      const ok = outcome(n);
      row.onTime += ok;
      row.passes += Number(ok >= 228);
      row.points += score(ok, n) * GAMMA ** step;
    }
  }
  return rows;
}

function improves(a, b) {
  return a.points > b.points + 1e-8 && a.passes >= b.passes && a.onTime >= b.onTime;
}

function select(baseline, incumbent, candidate) {
  const current = improves(incumbent, baseline) ? incumbent : baseline;
  return improves(candidate, current) ? candidate : current;
}

function train(c, seed, model) {
  const { train: seeds, test } = schedule(model.round, seed, model.recent);
  const previous = model.report?.selected.plan ?? fixed(c);
  for (const s of seeds) {
    const outcomes = simulate(c, s);
    update(c, model.q, outcomes);
    if (s === seed) {
      const ok = outcomes(start(c));
      model.shared.shifts++;
      model.shared.passes += Number(ok >= 228);
      model.shared.onTime += ok;
    }
  }
  if (seeds.includes(seed)) model.recent = [...model.recent.slice(-63), seed];
  model.samples += seeds.length;
  model.round++;
  const [baseline, incumbent, candidate] = evaluate(c, test, [fixed(c), previous, greedy(c, model.q)]);
  const selected = select(baseline, incumbent, candidate);
  const decision = selected === candidate ? 'promoted' : selected === incumbent ? 'retained' : 'baseline';
  for (const row of [baseline, incumbent, candidate]) {
    row.points = +(row.points * HORIZON / TEST_SHIFTS).toFixed(3);
  }
  model.report = { shared: { ...model.shared }, shifts: TEST_SHIFTS, orders: 240 * TEST_SHIFTS, decision, baseline, candidate, selected };
  return model;
}

module.exports = { initial, train, score, schedule, update, greedy, select };
