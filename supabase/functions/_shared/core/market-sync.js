/**
 * A-share market discovery.
 *
 * The pool is long-lived, but it also needs a way to discover new stocks from
 * the market. This module turns a bulk market snapshot into pool candidates by
 * running exactly the same rule engine used by the rest of the plugin.
 */

import { buildTimeline, createStock } from './seed.js';
import { evaluateRules, refreshMonitoring } from './rule-engine.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function marketCapRange(rules) {
  let min = null;
  let max = null;
  for (const rule of rules.filter((item) => item.enabled !== false)) {
    for (const condition of rule.conditions || []) {
      if (condition.field !== 'market_cap') continue;
      if (condition.operator === 'between') {
        min = min == null ? condition.value : Math.max(min, condition.value);
        max = max == null ? condition.value2 : Math.min(max, condition.value2);
      } else if (condition.operator === 'gte') {
        min = min == null ? condition.value : Math.max(min, condition.value);
      } else if (condition.operator === 'lte') {
        max = max == null ? condition.value : Math.min(max, condition.value);
      }
    }
  }
  return { min, max };
}

function viewOf(entry, now) {
  return {
    code: entry.code,
    name: entry.name,
    industry: entry.industry,
    board: entry.board,
    origin: 'auto',
    excluded: false,
    deleted: false,
    monitoring: false,
    fundamentals: {
      marketCap: entry.marketCap,
      floatMarketCap: entry.floatMarketCap,
      dividendYield: entry.dividendYield,
      peTtm: entry.peTtm,
      pb: entry.pb,
      roe: entry.roe,
      industry: entry.industry,
      reportDate: entry.tradeDate || '',
    },
    quote: {
      price: entry.price,
      prevClose: entry.prevClose,
      open: entry.price,
      high: entry.price,
      low: entry.price,
      changePct: entry.changePct,
      amount: entry.amount,
      turnoverRate: entry.turnover,
      volumeRatio: entry.volumeRatio,
      amplitude: entry.amplitude,
      updatedAt: now.toISOString(),
    },
    limitStats: {
      d5: { up: 0, down: 0 },
      m1: { up: 0, down: 0 },
      m3: { up: 0, down: 0 },
      y1: { up: 0, down: 0 },
    },
    technicals: { consecutiveUpDays: 0, newHighDays: 0 },
  };
}

function summarize(entry) {
  return {
    code: entry.code,
    name: entry.name,
    industry: entry.industry,
    price: entry.price,
    changePct: entry.changePct,
    marketCap: entry.marketCap,
    dividendYield: entry.dividendYield,
    peTtm: entry.peTtm,
    pb: entry.pb,
    roe: entry.roe,
  };
}

/**
 * Scan the market and evaluate every snapshot row against the enabled pool
 * rules. Does not mutate state.
 */
export async function scanMarket({ state, provider, maxAdd = 60, now = new Date() }) {
  if (typeof provider.get_market_snapshot !== 'function') {
    throw new Error('当前数据源不支持全市场扫描，请在系统设置切换为东方财富');
  }
  const enabledRules = state.poolRules.filter((rule) => rule.enabled !== false);
  if (enabledRules.length === 0) throw new Error('没有启用的股票池筛选规则');

  const snapshot = await provider.get_market_snapshot();
  if (!snapshot || !Array.isArray(snapshot.stocks) || snapshot.stocks.length === 0) {
    throw new Error('全市场行情快照为空');
  }
  const existing = new Map(state.stocks.map((stock) => [stock.code, stock]));
  const candidates = [];
  const updates = [];
  let matchedExisting = 0;
  let skippedExcluded = 0;
  let skippedDeleted = 0;
  let skippedManual = 0;

  for (const entry of snapshot.stocks) {
    if (!entry || !/^\d{6}$/.test(String(entry.code || ''))) continue;
    const view = viewOf(entry, now);
    const passed = evaluateRules(enabledRules, view).passed;
    const current = existing.get(entry.code);
    if (current) {
      if (current.deleted) {
        skippedDeleted += 1;
        continue;
      }
      if (current.excluded) {
        skippedExcluded += 1;
        continue;
      }
      if (current.origin === 'manual') {
        skippedManual += 1;
        continue;
      }
      if (passed) matchedExisting += 1;
      updates.push({ stock: current, entry, passed });
      continue;
    }
    if (passed) candidates.push(entry);
  }

  const usesDividend = enabledRules.some((rule) => (rule.conditions || []).some((condition) => condition.field === 'dividend_yield'));
  candidates.sort((left, right) => {
    if (usesDividend) {
      const byDividend = (right.dividendYield || 0) - (left.dividendYield || 0);
      if (Math.abs(byDividend) > 0.001) return byDividend;
    }
    return (right.marketCap || 0) - (left.marketCap || 0)
      || (right.dividendYield || 0) - (left.dividendYield || 0);
  });

  const limit = clamp(Number(maxAdd) || 60, 1, 200);
  const selected = candidates.slice(0, limit);
  const missingFields = Array.isArray(snapshot.missingFields) ? snapshot.missingFields : [];
  const usedFields = new Set();
  for (const rule of enabledRules) {
    for (const condition of rule.conditions || []) usedFields.add(condition.field);
  }
  const unsupportedFields = missingFields.filter((field) => usedFields.has(field));
  if (unsupportedFields.length > 0) {
    throw new Error(`当前全市场扫描源不支持字段：${unsupportedFields.join('、')}，请先在规则中移除这些条件`);
  }
  if (usedFields.has('dividend_yield') && snapshot.dividendDataAvailable === false) {
    throw new Error('股息率数据暂时不可用，请稍后重试全市场扫描');
  }

  return {
    snapshot: {
      total: snapshot.total,
      tradeDate: snapshot.tradeDate,
      failedPages: snapshot.failedPages || 0,
      dividendDataAvailable: snapshot.dividendDataAvailable !== false,
      source: snapshot.source || 'market',
    },
    matchedNew: candidates.length,
    matchedExisting,
    selected,
    candidates: candidates.slice(0, 20).map(summarize),
    updates,
    limit,
    capRange: marketCapRange(enabledRules),
    skippedExcluded,
    skippedDeleted,
    skippedManual,
    unsupportedFields,
    ruleNames: enabledRules.map((rule) => rule.name),
  };
}

/** Apply a previously computed scan to the persistent state. */
export function applyMarketScan({ state, scan, now = new Date() }) {
  const added = [];
  for (const { stock, entry } of scan.updates) {
    stock.name = entry.name;
    stock.industry = entry.industry;
    stock.fundamentals = {
      ...stock.fundamentals,
      marketCap: entry.marketCap,
      floatMarketCap: entry.floatMarketCap,
      dividendYield: entry.dividendYield,
      peTtm: entry.peTtm,
      pb: entry.pb,
      roe: entry.roe,
      industry: entry.industry,
      reportDate: entry.tradeDate || stock.fundamentals?.reportDate || '',
    };
    stock.updatedAt = now.toISOString();
  }

  for (const entry of scan.selected) {
    const stock = createStock({
      ...entry,
      origin: 'auto',
      tags: ['全市场筛选'],
      note: '由全市场筛选自动入池；行情与财务字段会随监控刷新。',
    }, state.tradeDate, now);
    stock.timeline = buildTimeline(stock, state.tradeDate);
    stock.timeline.unshift({
      id: `tl_market_sync_${stock.code}_${Date.now()}`,
      at: now.toISOString(),
      type: 'event',
      title: '全市场筛选入池',
      text: `满足「${scan.ruleNames.join(' / ')}」，自动加入股票池。`,
    });
    state.stocks.push(stock);
    added.push(stock.code);
  }

  refreshMonitoring(state.stocks, state.poolRules);
  const summary = {
    at: now.toISOString(),
    total: scan.snapshot.total,
    tradeDate: scan.snapshot.tradeDate,
    matchedNew: scan.matchedNew,
    matchedExisting: scan.matchedExisting,
    added: added.length,
    addedCodes: added,
    updated: scan.updates.length,
    capped: scan.matchedNew > scan.selected.length,
    maxAdd: scan.limit,
    skippedExcluded: scan.skippedExcluded,
    skippedDeleted: scan.skippedDeleted,
    skippedManual: scan.skippedManual,
    unsupportedFields: scan.unsupportedFields,
    ruleNames: scan.ruleNames,
  };
  state.marketSync = summary;
  return summary;
}
