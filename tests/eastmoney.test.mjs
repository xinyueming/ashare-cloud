import test from 'node:test';
import assert from 'node:assert/strict';

import { EastmoneyStockDataProvider } from '../packages/core/src/provider.js';

const QUOTE = {
  rc: 0,
  data: {
    f43: 144266,
    f44: 145600,
    f45: 143170,
    f46: 145000,
    f47: 29847,
    f48: 4316023208.0,
    f50: 79,
    f57: '600519',
    f58: '贵州茅台',
    f59: 2,
    f60: 145770,
    f116: 1803442722498.66,
    f117: 1803442722498.66,
    f127: '白酒Ⅱ',
    f162: 2098,
    f164: 2195,
    f167: 665,
    f168: 24,
    f169: -1504,
    f170: -103,
    f171: 167,
    f173: 24.47,
  },
};

const klines = [];
for (let index = 0; index < 30; index += 1) {
  const day = String(index + 1).padStart(2, '0');
  const pct = index === 28 ? 9.9 : index === 29 ? -9.95 : 0.4;
  klines.push(`2026-10-${day},1400,1420,1430,1390,1000,1000000,1.2,${pct},1.0,0.2`);
}

const KLINES = { rc: 0, data: { klines } };
const daysAgo = (days) => `${new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)} 00:00:00`;
const DIVIDEND = {
  success: true,
  result: {
    data: [
      { EX_DIVIDEND_DATE: daysAgo(60), PRETAX_BONUS_RMB: 280.2423, ASSIGN_PROGRESS: '实施分配' },
      { EX_DIVIDEND_DATE: daysAgo(120), PRETAX_BONUS_RMB: 239.57, ASSIGN_PROGRESS: '实施分配' },
    ],
  },
};
const TRENDS = {
  rc: 0,
  data: {
    trends: [
      '2026-11-18 09:30,1450.00,1450.00,1450.00,1450.00,781,113245000.00,1450.000',
      '2026-11-18 09:31,1448.02,1444.72,1448.02,1440.03,959,138469209.00,1446.617',
    ],
  },
};

function response(payload) {
  return {
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify(payload);
    },
  };
}

function fakeFetch(url) {
  if (url.includes('/api/qt/stock/get')) return Promise.resolve(response(QUOTE));
  if (url.includes('/api/qt/stock/kline/get')) return Promise.resolve(response(KLINES));
  if (url.includes('/api/data/v1/get')) return Promise.resolve(response(DIVIDEND));
  if (url.includes('/api/qt/stock/trends2/get')) return Promise.resolve(response(TRENDS));
  return Promise.reject(new Error(`unexpected URL: ${url}`));
}

test('Eastmoney provider normalizes quote, dividend, limit stats, and intraday', async () => {
  const provider = new EastmoneyStockDataProvider({ fetchImpl: fakeFetch });
  const stock = {
    code: '600519',
    name: '贵州茅台',
    board: 'main',
    fundamentals: { dividendYield: 1.0, reportDate: '2026-09-30' },
    quote: {},
  };
  const quote = await provider.get_realtime_quote('600519', {
    stock,
    now: new Date('2026-11-18T15:05:00+08:00'),
    dateKey: '2026-11-18',
    minute: 14 * 60 + 35,
  });
  assert.equal(quote.name, '贵州茅台');
  assert.equal(quote.price, 1442.66);
  assert.equal(quote.prevClose, 1457.7);
  assert.equal(quote.changePct, -1.03);
  assert.equal(quote.amount, 43.16);
  assert.equal(quote.fundamentals.marketCap, 18034.43);
  assert.equal(quote.fundamentals.peTtm, 21.95);
  assert.equal(quote.fundamentals.pb, 6.65);
  assert.equal(quote.fundamentals.roe, 24.47);
  assert.equal(quote.fundamentals.dividendYield, 1);
  assert.equal(quote.limitStats, undefined);

  const limits = await provider.get_limit_statistics('600519', { stock });
  assert.equal(limits.m1.up, 1);
  assert.equal(limits.m1.down, 1);

  const basic = await provider.get_stock_basic('600519');
  assert.equal(basic.name, '贵州茅台');
  assert.equal(basic.board, 'main');
  assert.equal(basic.dividendYield, 3.6);
  assert.equal(basic.marketCap, 18034.43);

  const history = await provider.get_historical_quotes('600519', { days: 30 });
  assert.equal(history.length, 30);
  assert.equal(history[0].date, '2026-10-01');

  const intraday = await provider.intradayFor(stock, { dateKey: '2026-11-18' });
  assert.equal(intraday.length, 2);
  assert.equal(intraday[0].time, '09:30');
  assert.equal(intraday[1].price, 1444.72);
});

