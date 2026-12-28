import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSeed } from '../packages/core/src/seed.js';
import { createMonitor } from '../packages/core/src/monitor.js';

test('monitor uses the batch quote path and only polls monitoring stocks', async () => {
  const now = new Date('2026-11-27T14:30:00+08:00');
  const state = buildSeed(now);
  const monitoringCodes = state.stocks.filter((stock) => stock.monitoring).map((stock) => stock.code).sort();
  const activeCount = state.stocks.filter((stock) => !stock.deleted && !stock.excluded).length;
  assert.ok(activeCount > monitoringCodes.length, 'fixture has paused but active stocks');

  let batchCalls = 0;
  let singleCalls = 0;
  let receivedCodes = null;
  const provider = {
    describe() {
      return { name: 'fake-batch', mode: 'live', capabilities: ['get_realtime_quotes'] };
    },
    async get_realtime_quotes(codes) {
      batchCalls += 1;
      receivedCodes = [...codes].sort();
      const map = new Map();
      for (const code of codes) {
        map.set(code, {
          code,
          name: code,
          price: 10,
          prevClose: 9.9,
          changePct: 1.01,
          amount: 5,
          turnoverRate: 2,
          volumeRatio: 1.2,
          amplitude: 2,
          updatedAt: now.toISOString(),
        });
      }
      return map;
    },
    async get_realtime_quote() {
      singleCalls += 1;
      throw new Error('single quote path should not be used');
    },
  };

  const monitor = createMonitor({
    getState: () => state,
    getProvider: () => provider,
    save: async () => {},
    analyzeEvent: async () => null,
    analyzeStock: async () => null,
  });

  const result = await monitor.tick({ now, source: 'test', evaluate: false });
  assert.equal(batchCalls, 1);
  assert.equal(singleCalls, 0);
  assert.deepEqual(receivedCodes, monitoringCodes);
  assert.equal(result.errors.length, 0);
  assert.equal(result.quotes, monitoringCodes.length);
});
