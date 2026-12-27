/**
 * Morning review of the previous trading day's broadcasts.
 *
 * The review is deliberately a measurement, not a rule: for every unique stock
 * that was broadcast on the target day, fetch a quote at review time and count
 * how many are up. The denominator is the number of broadcast stocks, so a
 * missing quote still counts against the advance ratio (it is reported
 * separately as `missingCount`).
 */

import { dateKeyOf, isTradingDay, minuteOfDay, previousTradingDateKey, round2, timeKeyOf } from './market.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_REVIEWS = 240;
export const REVIEW_TIMES = [
  { time: '09:16', minute: 9 * 60 + 16 },
  { time: '10:30', minute: 10 * 60 + 30 },
  { time: '14:15', minute: 14 * 60 + 15 },
];

function withTimeout(promise, ms, label = '复盘行情') {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} 超时`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? round2((sorted[middle - 1] + sorted[middle]) / 2)
    : round2(sorted[middle]);
}

/** Unique stocks broadcast on one trade date, keeping the latest event. */
export function broadcastsForDate(state, targetDate) {
  const byCode = new Map();
  for (const event of state.events || []) {
    if (event.tradeDate !== targetDate) continue;
    const current = byCode.get(event.code);
    if (!current) {
      byCode.set(event.code, {
        code: event.code,
        name: event.name,
        eventCount: 1,
        eventIds: [event.id],
        latestEvent: event,
        firstEvent: event,
      });
      continue;
    }
    current.eventCount += 1;
    current.eventIds.push(event.id);
    if (String(event.triggeredAt) > String(current.latestEvent.triggeredAt)) current.latestEvent = event;
    if (String(event.triggeredAt) < String(current.firstEvent.triggeredAt)) current.firstEvent = event;
    if (event.name) current.name = event.name;
  }
  return [...byCode.values()].sort((left, right) => left.code.localeCompare(right.code));
}

async function fetchReviewQuotes({ state, provider, codes, targetDate, now }) {
  const quotes = new Map();
  if (typeof provider.get_realtime_quotes === 'function') {
    try {
      const batch = await provider.get_realtime_quotes(codes);
      if (batch instanceof Map) for (const [code, quote] of batch) quotes.set(code, quote);
    } catch (error) {
      console.warn('[ashare-broadcast] review batch quote failed:', error && error.message);
    }
  }
  const missing = codes.filter((code) => !quotes.has(code));
  if (missing.length > 0) {
    const fetched = await mapLimit(missing, 3, async (code) => {
      const stock = state.stocks.find((item) => item.code === code);
      try {
        const quote = await withTimeout(
          provider.get_realtime_quote(code, {
            stock: stock || { code, name: code, board: 'main' },
            dateKey: targetDate,
            minute: minuteOfDay(now),
            now,
          }),
          12_000,
        );
        return [code, quote];
      } catch (error) {
        console.warn('[ashare-broadcast] review quote failed:', code, error && error.message);
        return [code, null];
      }
    });
    for (const [code, quote] of fetched) {
      if (quote) quotes.set(code, quote);
    }
  }
  return quotes;
}

/**
 * Run one review and append it to `state.reviews`. Does not save; the caller
 * owns persistence.
 */
export async function runReview({ state, provider, targetDate, trigger = 'manual', slot = null, now = new Date() }) {
  const date = DATE_PATTERN.test(String(targetDate || ''))
    ? String(targetDate)
    : previousTradingDateKey(now);
  const broadcasts = broadcastsForDate(state, date);
  if (broadcasts.length === 0) {
    const error = new Error(`${date} 没有播报记录，无法复盘`);
    error.code = 'NO_BROADCASTS';
    throw error;
  }

  const quotes = await fetchReviewQuotes({
    state,
    provider,
    codes: broadcasts.map((item) => item.code),
    targetDate: date,
    now,
  });

  const stocks = broadcasts.map((item) => {
    const stock = state.stocks.find((candidate) => candidate.code === item.code);
    const quote = quotes.get(item.code) || null;
    const price = Number(quote?.price);
    const prevClose = Number(quote?.prevClose);
    let reviewChangePct = Number(quote?.changePct);
    if (!Number.isFinite(reviewChangePct)) {
      reviewChangePct = price > 0 && prevClose > 0 ? round2((price / prevClose - 1) * 100) : null;
    }
    let status = 'missing';
    if (Number.isFinite(reviewChangePct)) {
      if (reviewChangePct > 0.0001) status = 'up';
      else if (reviewChangePct < -0.0001) status = 'down';
      else status = 'flat';
    }
    return {
      code: item.code,
      name: item.name || stock?.name || item.code,
      industry: stock?.industry || '—',
      eventCount: item.eventCount,
      eventIds: item.eventIds,
      broadcastAt: item.latestEvent?.triggeredAt || null,
      firstBroadcastAt: item.firstEvent?.triggeredAt || null,
      eventPrice: item.latestEvent?.price ?? null,
      eventChangePct: item.latestEvent?.changePct ?? null,
      reviewPrice: Number.isFinite(price) && price > 0 ? round2(price) : null,
      reviewPrevClose: Number.isFinite(prevClose) && prevClose > 0 ? round2(prevClose) : null,
      reviewChangePct: Number.isFinite(reviewChangePct) ? round2(reviewChangePct) : null,
      status,
      quoteAt: quote?.updatedAt || null,
    };
  }).sort((left, right) => {
    const rank = { up: 0, flat: 1, down: 2, missing: 3 };
    return rank[left.status] - rank[right.status]
      || (right.reviewChangePct ?? -999) - (left.reviewChangePct ?? -999)
      || left.code.localeCompare(right.code);
  });

  const totalStocks = stocks.length;
  const upCount = stocks.filter((item) => item.status === 'up').length;
  const downCount = stocks.filter((item) => item.status === 'down').length;
  const flatCount = stocks.filter((item) => item.status === 'flat').length;
  const missingCount = stocks.filter((item) => item.status === 'missing').length;
  const validCount = totalStocks - missingCount;
  if (validCount === 0) {
    const error = new Error('复盘行情全部缺失，请稍后重试');
    error.code = 'NO_QUOTES';
    throw error;
  }
  const validChanges = stocks.filter((item) => Number.isFinite(item.reviewChangePct)).map((item) => item.reviewChangePct);
  const reviewedAt = now.toISOString();
  const review = {
    id: `rev_${date}_${Date.now()}`,
    targetDate: date,
    reviewDate: dateKeyOf(now),
    reviewTime: timeKeyOf(now),
    performedAt: reviewedAt,
    trigger: trigger === 'scheduled' ? 'scheduled' : 'manual',
    slot: slot || null,
    targetLabel: date,
    totalStocks,
    eventCount: stocks.reduce((sum, item) => sum + item.eventCount, 0),
    upCount,
    downCount,
    flatCount,
    missingCount,
    validCount,
    advanceRatio: totalStocks > 0 ? round2((upCount / totalStocks) * 100) : 0,
    advanceRatioValid: validCount > 0 ? round2((upCount / validCount) * 100) : 0,
    avgChangePct: validChanges.length > 0 ? round2(validChanges.reduce((sum, value) => sum + value, 0) / validChanges.length) : null,
    medianChangePct: median(validChanges),
    stocks,
  };

  state.reviews = Array.isArray(state.reviews) ? state.reviews : [];
  state.reviews.unshift(review);
  state.reviews.sort((left, right) => String(right.performedAt).localeCompare(String(left.performedAt)));
  state.reviews = state.reviews.slice(0, MAX_REVIEWS);
  state.updatedAt = reviewedAt;
  return review;
}

/** Factory used by the host scheduler. */
export function createReviewService({ getState, getProvider, save, now = () => new Date(), notifyReview = null }) {
  let inFlight = false;
  let lastAttemptAt = 0;

  async function run({ targetDate, trigger = 'manual', slot = null, at = now() } = {}) {
    if (inFlight) throw new Error('复盘正在进行，请稍后');
    inFlight = true;
    try {
      const review = await runReview({
        state: getState(),
        provider: getProvider(),
        targetDate,
        trigger,
        slot,
        now: at,
      });
      await save();
      if (notifyReview) {
        await notifyReview(review).catch((error) => {
          console.warn('[ashare-broadcast] review notification failed:', error && error.message);
        });
      }
      return review;
    } finally {
      inFlight = false;
    }
  }

  async function tickIfDue(at = now()) {
    const state = getState();
    if (!state || state.settings?.reviewEnabled === false) return { skipped: 'disabled' };
    if (!isTradingDay(at)) return { skipped: 'holiday' };
    const minute = minuteOfDay(at);
    const due = REVIEW_TIMES.filter((item) => minute >= item.minute);
    if (due.length === 0) return { skipped: 'before-review' };
    const slot = due[due.length - 1];
    const reviewDate = dateKeyOf(at);
    if ((state.reviews || []).some((review) => (
      review.reviewDate === reviewDate
      && review.trigger === 'scheduled'
      && (review.slot === slot.time || (!review.slot && review.reviewTime === slot.time))
    ))) {
      return { skipped: 'already-reviewed' };
    }
    const targetDate = previousTradingDateKey(at);
    if (lastAttemptAt > 0 && at.getTime() - lastAttemptAt < 60_000) return { skipped: 'retry-cooldown' };
    lastAttemptAt = at.getTime();
    try {
      const review = await run({ targetDate, trigger: 'scheduled', slot: slot.time, at });
      console.info(`[ashare-broadcast] scheduled review ${slot.time} ${targetDate}: ${review.upCount}/${review.totalStocks} up`);
      return { review };
    } catch (error) {
      if (error?.code === 'NO_BROADCASTS') return { skipped: 'no-broadcasts' };
      console.warn('[ashare-broadcast] scheduled review failed:', error && error.message);
      return { skipped: 'error', error: error?.message };
    }
  }

  return { run, tickIfDue };
}
