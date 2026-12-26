import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSeed } from '../packages/core/src/seed.js';
import { applyMarketScan, scanMarket } from '../packages/core/src/market-sync.js';

const NOW = new Date('2026-11-19T14:30:00+08:00');

function entry(overrides) {
  return {
    code: '600000',
    name: '测试银行',
    industry: '银行',
    board: 'main',
    price: 10,
    changePct: 1.2,
    prevClose: 9.88,
    marketCap: 1000,
    floatMarketCap: 800,
    floatRatio: 0.8,
    dividendYield: 4.2,
    peTtm: 8,
    pb: 0.9,
    roe: 11.25,
    amount: 0,
    turnover: 0,
    volumeRatio: 0,
    amplitude: 0,
    openGap: 0,
    ...overrides,
  };
}

test('market scan adds only new rule matches and never overrides exclusions', async () => {
  const state = buildSeed(NOW);
  const before = state.stocks.length;
  const provider = {
    async get_market_snapshot() {
      return {
        stocks: [
          entry({ code: '600000', name: '浦发银行', marketCap: 900, dividendYield: 4.6 }),
          entry({ code: '600001', name: '超大盘样本', marketCap: 9000, dividendYield: 5 }),
          entry({ code: '000002', name: '万科A', marketCap: 300, dividendYield: 6 }),
          entry({ code: '600519', name: '贵州茅台', marketCap: 900, dividendYield: 6 }),
          entry({ code: '601225', name: '陕西煤业', marketCap: 1200, dividendYield: 5.5 }),
        ],
        total: 5,
        pages: 1,
        failedPages: 0,
        tradeDate: '2026-11-18',
        source: 'test',
        dividendDataAvailable: true,
        missingFields: [],
      };
    },
  };
  const scan = await scanMarket({ state, provider, maxAdd: 10, now: NOW });
  assert.equal(scan.matchedNew, 1);
  assert.equal(scan.candidates[0].code, '600000');
  assert.equal(scan.skippedExcluded, 1);
  assert.equal(scan.skippedManual, 1);
  assert.equal(scan.updates.length, 1);

  const summary = applyMarketScan({ state, scan, now: NOW });
  assert.equal(summary.added, 1);
  assert.equal(state.stocks.length, before + 1);
  const added = state.stocks.find((stock) => stock.code === '600000');
  assert.equal(added.origin, 'auto');
  assert.equal(added.monitoring, true);
  assert.equal(added.fundamentals.dividendYield, 4.6);
  assert.equal(state.marketSync.added, 1);

  const excluded = state.stocks.find((stock) => stock.code === '000002');
  assert.equal(excluded.excluded, true);
  assert.equal(excluded.monitoring, false);
});

test('market scan reports when the import limit is reached', async () => {
  const state = buildSeed(NOW);
  const provider = {
    async get_market_snapshot() {
      return {
        stocks: [
          entry({ code: '600020', marketCap: 500, dividendYield: 5 }),
          entry({ code: '600021', marketCap: 600, dividendYield: 4.9 }),
          entry({ code: '600022', marketCap: 700, dividendYield: 4.8 }),
        ],
        total: 3,
        pages: 1,
        failedPages: 0,
        tradeDate: '2026-11-18',
        source: 'test',
        dividendDataAvailable: true,
        missingFields: [],
      };
    },
  };
  const scan = await scanMarket({ state, provider, maxAdd: 2, now: NOW });
  assert.equal(scan.matchedNew, 3);
  assert.equal(scan.selected.length, 2);
  const summary = applyMarketScan({ state, scan, now: NOW });
  assert.equal(summary.added, 2);
  assert.equal(summary.capped, true);
});

