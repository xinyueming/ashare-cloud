import test from 'node:test';
import assert from 'node:assert/strict';

import { EastmoneyStockDataProvider } from '../packages/core/src/provider.js';

function tencentLine() {
  const fields = Array(88).fill('');
  Object.assign(fields, {
    1: 'Test Corp',
    2: '601225',
    3: '28.82',
    4: '29.10',
    5: '29.22',
    32: '-0.96',
    33: '29.32',
    34: '28.72',
    37: '66357.1711',
    38: '0.24',
    39: '13.23',
    43: '2.06',
    44: '2794.10',
    45: '2794.10',
    46: '2.61',
    49: '0.86',
  });
  return `v_sh601225="${fields.join('~')}";`;
}

function binaryResponse(text) {
  return {
    ok: true,
    status: 200,
    async arrayBuffer() {
      return Buffer.from(text, 'ascii');
    },
  };
}

test('batch quotes prefer Tencent and normalize the fields used by monitoring', async () => {
  const provider = new EastmoneyStockDataProvider({
    fetchImpl: async (url) => {
      assert.match(url, /qt\.gtimg\.cn/);
      return binaryResponse(tencentLine());
    },
  });
  const result = await provider.get_realtime_quotes(['601225']);
  const quote = result.get('601225');
  assert.ok(quote);
  assert.equal(quote.name, 'Test Corp');
  assert.equal(quote.price, 28.82);
  assert.equal(quote.changePct, -0.96);
  assert.equal(quote.amount, 6.64);
  assert.equal(quote.turnoverRate, 0.24);
  assert.equal(quote.volumeRatio, 0.86);
  assert.equal(quote.amplitude, 2.06);
  assert.equal(quote.fundamentals.marketCap, 2794.1);
  assert.equal(quote.fundamentals.peTtm, 13.23);
  assert.equal(quote.fundamentals.pb, 2.61);
});

test('batch quotes fall back to Eastmoney when Tencent is unavailable', async () => {
  const provider = new EastmoneyStockDataProvider({
    fetchImpl: async (url) => {
      if (url.includes('qt.gtimg.cn')) throw new Error('Tencent unavailable');
      assert.match(url, /ulist\.np\/get/);
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            data: {
              diff: [{
                f12: '601225', f14: '陕西煤业', f2: 29.1, f3: 0.62, f6: 659000000,
                f7: 1.2, f8: 0.23, f9: 12.4, f10: 0.77, f15: 29.2, f16: 28.7,
                f17: 28.9, f18: 28.92, f20: 282125000000, f21: 282125000000,
                f23: 2.64, f100: '煤炭开采',
              }],
            },
          });
        },
      };
    },
  });
  const result = await provider.get_realtime_quotes(['601225']);
  const quote = result.get('601225');
  assert.ok(quote);
  assert.equal(quote.name, '陕西煤业');
  assert.equal(quote.price, 29.1);
  assert.equal(quote.amount, 6.59);
  assert.equal(quote.fundamentals.industry, '煤炭开采');
});
