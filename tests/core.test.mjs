import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSeed, buildCatalog, DEMO_SCENARIOS } from '../packages/core/src/seed.js';
import {
  buildDedupKey,
  computePoolMembership,
  evaluateCondition,
  refreshMonitoring,
} from '../packages/core/src/rule-engine.js';
import { buildView } from '../packages/core/src/view.js';
import { limitPrices } from '../packages/core/src/market.js';
import { createProvider } from '../packages/core/src/provider.js';
import { createMonitor } from '../packages/core/src/monitor.js';
import { createActions } from '../packages/core/src/actions.js';

const NOW = new Date('2026-11-18T14:18:00+08:00');

function freshState() {
  return buildSeed(NOW);
}

test('seed contains a realistic pool and today events', () => {
  const state = freshState();
  assert.equal(state.stocks.length, 24);
  assert.equal(state.poolRules.length, 2);
  assert.equal(state.monitorRules.length, 3);
  assert.ok(state.events.length >= 9);
  const catalog = buildCatalog();
  const view = buildView({
    state,
    catalog,
    providerMeta: { name: 'MockStockDataProvider' },
    ai: { configured: false },
    now: NOW,
  });
  assert.equal(view.derived.poolCount, 21);
  assert.equal(view.derived.monitoringCount, 19);
  assert.equal(view.derived.excludedCount, 2);
  assert.equal(view.derived.todayEventCount, 9);
  assert.equal(view.derived.todayHitCount, 8);
  assert.equal(view.derived.todayBroadcastCount, 9);
  assert.ok(view.rules.chips.some((chip) => chip.includes('股息率')));
});

test('manual exclusion outranks automatic screening', () => {
  const state = freshState();
  const stock = state.stocks.find((item) => item.code === '601225');
  assert.equal(computePoolMembership(stock, state.poolRules), true);
  stock.excluded = true;
  assert.equal(computePoolMembership(stock, state.poolRules), false);
  stock.excluded = false;
  stock.deleted = true;
  assert.equal(computePoolMembership(stock, state.poolRules), false);
});

test('manual additions stay monitored even when they fail screening', () => {
  const state = freshState();
  const maotai = state.stocks.find((item) => item.code === '600519');
  assert.equal(maotai.origin, 'manual');
  assert.equal(maotai.fundamentals.marketCap > 5000, true);
  assert.equal(computePoolMembership(maotai, state.poolRules), true);
});

test('between is inclusive and uses the declared field', () => {
  const stock = freshState().stocks.find((item) => item.code === '601225');
  const condition = { field: 'change_pct', operator: 'between', value: 2, value2: 6 };
  stock.quote.changePct = 2;
  assert.equal(evaluateCondition(condition, stock).passed, true);
  stock.quote.changePct = 6;
  assert.equal(evaluateCondition(condition, stock).passed, true);
  stock.quote.changePct = 6.01;
  assert.equal(evaluateCondition(condition, stock).passed, false);
});

test('dedup key contains trade date, code, rule id, and level', () => {
  assert.equal(
    buildDedupKey({ tradeDate: '2026-11-18', code: '601225', ruleId: 'mon_gain', level: 1 }),
    '2026-11-18|601225|mon_gain|L1',
  );
});

test('mock provider is deterministic for one date and minute', () => {
  const state = freshState();
  const provider = createProvider({ catalog: buildCatalog() });
  const stock = state.stocks.find((item) => item.code === '601225');
  const first = provider.quoteFor(stock, { dateKey: '2026-11-18', minute: 858, now: NOW });
  const second = provider.quoteFor(stock, { dateKey: '2026-11-18', minute: 858, now: NOW });
  assert.deepEqual(first, second);
  assert.ok(first.price > 0);
  assert.ok(Math.abs(first.changePct) < 11);
});

test('price limits follow the board and ST rules', () => {
  assert.deepEqual(limitPrices(10, 'main', '浦发银行'), { ratio: 0.1, up: 11, down: 9 });
  assert.deepEqual(limitPrices(10, 'chinext', '宁德时代'), { ratio: 0.2, up: 12, down: 8 });
  assert.deepEqual(limitPrices(10, 'main', 'ST测试'), { ratio: 0.05, up: 10.5, down: 9.5 });
});

test('AI policy is applied after the event and can be skipped', () => {
  const state = freshState();
  const first = state.events.find((event) => event.code === '601225' && event.ruleId === 'mon_gain');
  const second = state.events.find((event) => event.code === '601225' && event.ruleId === 'mon_volume');
  assert.equal(first.analysis.status, 'ready');
  assert.equal(second.analysis.status, 'skipped');
  assert.match(second.analysis.reason, /每天首次/);
});

test('a monitor pass creates alerts and the next pass is deduplicated', async () => {
  const state = freshState();
  const provider = {
    async get_realtime_quote(code, context) {
      return {
        ...context.stock.quote,
        price: Math.round(context.stock.prevClose * 1.025 * 100) / 100,
        changePct: 2.5,
        volumeRatio: 1.9,
        amount: 9.9,
        updatedAt: NOW.toISOString(),
      };
    },
    sparkFor() {
      return [1, 2, 3];
    },
  };
  let saves = 0;
  const notified = [];
  const monitor = createMonitor({
    getState: () => state,
    getProvider: () => provider,
    save: async () => { saves += 1; },
    analyzeEvent: async () => ({
      status: 'ready', provider: 'local', summary: 'stub', points: [], risk: '', generatedAt: NOW.toISOString(),
    }),
    analyzeStock: async () => ({ status: 'ready', provider: 'local', summary: 'stub', points: [], risk: [] }),
    notifyEvent: async (event) => { notified.push(event.id); },
  });
  const first = await monitor.tick({ now: NOW, source: 'test' });
  assert.ok(first.created > 0);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(notified.length >= 1);
  const before = state.events.length;
  const second = await monitor.tick({ now: new Date(NOW.getTime() + 60_000), source: 'test' });
  assert.equal(second.created, 0);
  assert.ok(second.suppressed > 0);
  assert.equal(state.events.length, before);
  assert.ok(saves >= 2);
});

test('actions add, exclude, delete, restore, and validate rules', async () => {
  const state = freshState();
  const catalog = buildCatalog();
  const provider = createProvider({ catalog });
  let refreshed = 0;
  const actions = createActions({
    getState: () => state,
    getProvider: () => provider,
    catalog,
    save: async () => {},
    monitor: {
      tick: async () => ({}),
      refreshQuotes: async () => { refreshed += 1; return { quotes: 1, errors: [] }; },
      analyzeOne: async () => ({ ok: true }),
    },
    now: () => NOW,
  });

  let result = await actions.run({ type: 'add_stock', payload: { code: '600036' } });
  assert.equal(result.ok, true);
  const added = state.stocks.find((stock) => stock.code === '600036');
  assert.equal(added.origin, 'manual');
  assert.equal(added.monitoring, true);

  result = await actions.run({ type: 'add_stock', payload: { code: '600036' } });
  assert.equal(result.ok, false);

  result = await actions.run({ type: 'exclude_stock', payload: { code: '600036', reason: '测试排除' } });
  assert.equal(result.ok, true);
  assert.equal(added.excluded, true);
  assert.equal(added.monitoring, false);

  result = await actions.run({ type: 'delete_stock', payload: { code: '600036' } });
  assert.equal(added.deleted, true);
  result = await actions.run({ type: 'restore_stock', payload: { code: '600036' } });
  assert.equal(added.deleted, false);
  assert.equal(added.excluded, false);
  assert.equal(added.monitoring, true);

  result = await actions.run({
    type: 'save_pool_rule',
    payload: { rule: { name: '坏规则', conditions: [{ field: 'change_pct', operator: 'between', value: 5, value2: 1 }] } },
  });
  assert.equal(result.ok, false);

  result = await actions.run({ type: 'save_settings', payload: { settings: { intervalSeconds: 5 } } });
  assert.equal(result.ok, false);
  result = await actions.run({ type: 'save_settings', payload: { settings: { aiMode: 'every', intervalSeconds: 30 } } });
  assert.equal(result.ok, true);
  assert.equal(state.settings.aiMode, 'every');

  result = await actions.run({ type: 'save_settings', payload: { settings: { provider: 'eastmoney' } } });
  assert.equal(result.ok, true);
  assert.equal(state.settings.provider, 'eastmoney');
  assert.equal(refreshed, 1);
  result = await actions.run({ type: 'save_settings', payload: { settings: { provider: 'unknown' } } });
  assert.equal(result.ok, false);

  result = await actions.run({ type: 'test_provider', payload: { provider: 'mock', code: '600519' } });
  assert.equal(result.ok, true);
  assert.equal(result.result.ok, true);
  assert.equal(result.result.sample.code, '600519');

  result = await actions.run({ type: 'refresh_quotes' });
  assert.equal(result.ok, true);
  assert.equal(result.result.quotes, 1);
});

test('import accepts comma, space, and newline separated six-digit codes', async () => {
  const state = freshState();
  const catalog = buildCatalog();
  const provider = createProvider({ catalog });
  const actions = createActions({
    getState: () => state,
    getProvider: () => provider,
    catalog,
    save: async () => {},
    monitor: {},
    now: () => NOW,
  });
  const result = await actions.run({
    type: 'import_stocks',
    payload: { text: '600036,招商银行\n000001 平安银行\n601225\n999999' },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.result.added.sort(), ['000001', '600036']);
  assert.deepEqual(result.result.skipped, ['601225']);
  assert.equal(result.result.errors.length, 1);
});

test('demo scenarios all address monitored stocks', () => {
  const state = freshState();
  for (const scenario of DEMO_SCENARIOS) {
    const stock = state.stocks.find((item) => item.code === scenario.code);
    assert.ok(stock, scenario.code);
    refreshMonitoring(state.stocks, state.poolRules);
    assert.equal(stock.monitoring, true, scenario.code);
  }
});

