/**
 * Read models returned by the HTTP API.
 *
 * The stored document is the source of truth. Views add derived status, counts,
 * and rule-evaluation summaries without mutating what the engine persisted.
 */

import { dateKeyOf, minuteOfDay } from './market.js';
import { monitorSnapshot } from './monitor.js';
import {
  FIELD_GROUPS,
  LEVELS,
  OPERATORS,
  RULE_FIELDS,
  conditionText,
  evaluateRule,
  evaluateRules,
  stockStatus,
  STATUS_LABELS,
} from './rule-engine.js';

function startOfToday(date) {
  return dateKeyOf(date);
}

/** Build the compact dashboard payload. */
export function buildView({ state, catalog, providerMeta, ai, feishu = null, now = new Date() }) {
  const today = startOfToday(now);
  const activeStocks = state.stocks.filter((stock) => !stock.deleted && !stock.excluded);
  const excludedStocks = state.stocks.filter((stock) => stock.excluded && !stock.deleted);
  const deletedStocks = state.stocks.filter((stock) => stock.deleted);
  const todayEvents = state.events.filter((event) => event.tradeDate === today);
  const todayNotifications = state.notifications.filter(
    (notification) => dateKeyOf(new Date(notification.createdAt)) === today,
  );
  const todayCodes = new Set(todayEvents.map((event) => event.code));
  const allReviews = Array.isArray(state.reviews) ? state.reviews : [];
  const reviews = allReviews.slice(0, 20).map((review, index) => ({
    ...review,
    stocks: index < 3 ? review.stocks : [],
  }));
  const latestReview = reviews[0] || null;
  const analyzed = todayEvents.filter(
    (event) => event.analysis?.status === 'ready' || event.analysis?.status === 'fallback',
  ).length;
  const enabledPool = state.poolRules.find((rule) => rule.enabled);
  const enabledMonitor = state.monitorRules.find((rule) => rule.enabled);
  const chips = [];
  if (enabledPool) {
    for (const condition of enabledPool.conditions) chips.push(conditionText(condition));
  } else {
    chips.push('股票池规则未启用');
  }
  if (enabledMonitor) {
    for (const condition of enabledMonitor.conditions) chips.push(conditionText(condition));
  }
  chips.push(`${state.settings.startTime} 实时监控`);

  const stocks = state.stocks.map((stock) => {
    const status = stockStatus(stock);
    return {
      ...stock,
      status,
      statusLabel: STATUS_LABELS[status],
      limitUp1m: stock.limitStats?.m1?.up ?? 0,
      limitDown1m: stock.limitStats?.m1?.down ?? 0,
    };
  });

  const catalogItems = [...catalog.values()]
    .map((entry) => ({
      ...entry,
      inPool: state.stocks.some((stock) => stock.code === entry.code && !stock.deleted),
    }))
    .sort((left, right) => left.code.localeCompare(right.code));

  const activeForRules = state.stocks.filter((stock) => !stock.deleted && !stock.excluded);
  const poolRules = state.poolRules.map((rule) => ({
    ...rule,
    matchedCount: activeForRules.filter((stock) => rule.enabled !== false && evaluateRule(rule, stock).passed).length,
  }));
  const monitorRules = state.monitorRules.map((rule) => ({
    ...rule,
    matchedNow: state.stocks.filter(
      (stock) => stock.monitoring && rule.enabled !== false && evaluateRule(rule, stock).passed,
    ).length,
  }));

  return {
    version: state.version,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
    tradeDate: state.tradeDate,
    settings: state.settings,
    poolRules,
    monitorRules,
    stocks,
    events: state.events,
    notifications: state.notifications,
    reviews,
    latestReview,
    catalog: catalogItems,
    fields: Object.entries(RULE_FIELDS).map(([id, definition]) => ({
      id,
      label: definition.label,
      unit: definition.unit,
      group: definition.group,
      groupLabel: FIELD_GROUPS[definition.group] || definition.group,
      digits: definition.digits,
    })),
    operators: Object.entries(OPERATORS).map(([id, definition]) => ({
      id,
      label: definition.label,
      needsSecondValue: definition.needsSecondValue,
    })),
    fieldGroups: Object.entries(FIELD_GROUPS).map(([id, label]) => ({ id, label })),
    levels: Object.entries(LEVELS).map(([value, label]) => ({ value: Number(value), label })),
    monitor: monitorSnapshot(state, now),
    provider: providerMeta,
    ai,
    feishu,
    rules: {
      chips,
      poolSummary: enabledPool
        ? enabledPool.conditions.map(conditionText).join(' 且 ')
        : '未启用股票池规则',
      monitorSummary: enabledMonitor
        ? enabledMonitor.conditions.map(conditionText).join(' 且 ')
        : '未启用监控规则',
      window: `${state.settings.startTime}–${state.settings.endTime}`,
    },
    derived: {
      totalCount: state.stocks.length,
      poolCount: activeStocks.length,
      monitoringCount: state.stocks.filter((stock) => stock.monitoring).length,
      excludedCount: excludedStocks.length,
      deletedCount: deletedStocks.length,
      todayHitCount: todayCodes.size,
      todayEventCount: todayEvents.length,
      todayBroadcastCount: todayNotifications.length,
      unreadCount: state.notifications.filter((notification) => !notification.read).length,
      analyzedToday: analyzed,
      highLevelToday: todayEvents.filter((event) => event.level >= 2).length,
      reviewCount: allReviews.length,
      lastReviewAt: latestReview?.performedAt || null,
      lastReviewAdvanceRatio: latestReview?.advanceRatio ?? null,
    },
    serverNow: now.toISOString(),
  };
}

/** Full detail for the right-side drawer. */
export async function buildStockDetail({ state, stock, provider, now = new Date() }) {
  const today = dateKeyOf(now);
  const minute = minuteOfDay(now);
  let intraday = [];
  if (typeof provider.intradayFor === 'function') {
    try {
      intraday = await provider.intradayFor(stock, { dateKey: today, minute });
    } catch {
      intraday = [];
    }
  }
  if (!Array.isArray(intraday) || intraday.length === 0) {
    intraday = (stock.spark || []).map((price, index) => ({
      index, time: '', price, avg: price, volume: 0,
    }));
  }
  let limitStats = stock.limitStats;
  if (typeof provider.get_limit_statistics === 'function') {
    try {
      const fetched = await provider.get_limit_statistics(stock.code, { stock });
      if (fetched) limitStats = fetched;
    } catch {
      // Keep the last known limit statistics if the vendor is unavailable.
    }
  }
  const events = state.events
    .filter((event) => event.code === stock.code)
    .sort((left, right) => right.triggeredAt.localeCompare(left.triggeredAt));
  const poolEvaluation = evaluateRules(state.poolRules, stock);
  const monitorEvaluations = state.monitorRules
    .filter((rule) => rule.enabled)
    .map((rule) => ({ rule, evaluation: evaluateRule(rule, stock) }));
  const latestEvent = events[0] || null;
  const latestAnalysis = latestEvent?.analysis?.status === 'ready' || latestEvent?.analysis?.status === 'fallback'
    ? latestEvent.analysis
    : stock.latestAnalysis || null;

  return {
    stock: {
      ...stock,
      limitStats,
      status: stockStatus(stock),
      statusLabel: STATUS_LABELS[stockStatus(stock)],
    },
    intraday,
    timeline: (stock.timeline || []).slice(0, 20),
    events: events.slice(0, 20),
    poolEvaluation,
    monitorEvaluations,
    latestAnalysis,
    analysisEventId: latestEvent?.id || null,
    serverNow: now.toISOString(),
    tradeDate: today,
  };
}
