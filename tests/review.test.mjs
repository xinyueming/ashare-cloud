import test from 'node:test';
import assert from 'node:assert/strict';

import { buildCatalog, buildSeed } from '../packages/core/src/seed.js';
import { createProvider } from '../packages/core/src/provider.js';
import { createReviewService, runReview } from '../packages/core/src/review.js';
import { createActions } from '../packages/core/src/actions.js';

const TRADE_DAY = new Date('2026-11-27T15:00:00+08:00');
const NEXT_REVIEW = new Date('2026-11-30T09:30:00+08:00');

test('review counts unique broadcast stocks and advance ratio', async () => {
  const state = buildSeed(TRADE_DAY);
  const provider = createProvider({ name: 'mock', catalog: buildCatalog() });
  const targetDate = '2026-11-27';
  const expectedCodes = new Set(state.events.filter((event) => event.tradeDate === targetDate).map((event) => event.code));
  assert.ok(expectedCodes.size > 0);

  const review = await runReview({
    state,
    provider,
    targetDate,
    trigger: 'manual',
    now: NEXT_REVIEW,
  });

  assert.equal(review.totalStocks, expectedCodes.size);
  assert.equal(review.upCount + review.downCount + review.flatCount + review.missingCount, review.totalStocks);
  assert.equal(review.advanceRatio, Math.round((review.upCount / review.totalStocks) * 10000) / 100);
  assert.equal(review.trigger, 'manual');
  assert.equal(state.reviews[0].id, review.id);
  assert.equal(review.stocks.length, expectedCodes.size);
});

test('scheduled reviews run at 09:16, 10:30 and 14:15 and target the previous trading day', async () => {
  const state = buildSeed(TRADE_DAY);
  const provider = createProvider({ name: 'mock', catalog: buildCatalog() });
  let saves = 0;
  const service = createReviewService({
    getState: () => state,
    getProvider: () => provider,
    save: async () => { saves += 1; },
    now: () => NEXT_REVIEW,
  });

  const morning = await service.tickIfDue(new Date('2026-11-30T09:16:00+08:00'));
  assert.ok(morning.review);
  assert.equal(morning.review.targetDate, '2026-11-27');
  assert.equal(morning.review.trigger, 'scheduled');
  assert.equal(morning.review.slot, '09:16');
  assert.equal(saves, 1);

  const sameSlot = await service.tickIfDue(new Date('2026-11-30T09:17:00+08:00'));
  assert.equal(sameSlot.skipped, 'already-reviewed');
  assert.equal(saves, 1);

  const midday = await service.tickIfDue(new Date('2026-11-30T10:30:00+08:00'));
  assert.equal(midday.review.slot, '10:30');
  assert.equal(midday.review.targetDate, '2026-11-27');
  assert.equal(saves, 2);

  const afternoon = await service.tickIfDue(new Date('2026-11-30T14:15:00+08:00'));
  assert.equal(afternoon.review.slot, '14:15');
  assert.equal(afternoon.review.targetDate, '2026-11-27');
  assert.equal(saves, 3);

  const repeated = await service.tickIfDue(new Date('2026-11-30T14:16:00+08:00'));
  assert.equal(repeated.skipped, 'already-reviewed');
  assert.equal(saves, 3);
});

test('review refuses unknown dates and holidays do not schedule', async () => {
  const state = buildSeed(TRADE_DAY);
  const provider = createProvider({ name: 'mock', catalog: buildCatalog() });
  await assert.rejects(
    () => runReview({ state, provider, targetDate: '2026-11-25', trigger: 'manual', now: NEXT_REVIEW }),
    /没有播报记录/,
  );
  const service = createReviewService({
    getState: () => state,
    getProvider: () => provider,
    save: async () => {},
    now: () => NEXT_REVIEW,
  });
  const holiday = await service.tickIfDue(new Date('2026-11-28T09:30:00+08:00'));
  assert.equal(holiday.skipped, 'holiday');
});

test('run_review action appends a manual review and saves', async () => {
  const state = buildSeed(TRADE_DAY);
  const provider = createProvider({ name: 'mock', catalog: buildCatalog() });
  let saves = 0;
  const actions = createActions({
    getState: () => state,
    getProvider: () => provider,
    catalog: buildCatalog(),
    save: async () => { saves += 1; },
    monitor: { refreshQuotes: async () => ({ quotes: 0 }) },
    now: () => NEXT_REVIEW,
  });
  const result = await actions.run({ type: 'run_review', payload: { targetDate: '2026-11-27' } });
  assert.equal(result.ok, true);
  assert.equal(result.result.trigger, 'manual');
  assert.equal(result.result.targetDate, '2026-11-27');
  assert.equal(state.reviews.length, 1);
  assert.equal(saves, 1);
});

