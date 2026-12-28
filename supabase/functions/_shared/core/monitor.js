/**
 * Intraday monitor: quotes -> rules -> dedup -> trigger event -> notification -> AI.
 *
 * There is deliberately no path from a language model back into the condition
 * check. A trigger exists only because `evaluateRule` returned true.
 */

import {
  dateKeyOf,
  formatHHMM,
  limitRatioFor,
  marketPhase,
  minuteOfDay,
  parseHHMM,
  round2,
  timeKeyOf,
} from './market.js';
import {
  buildDedupKey,
  buildTriggerReasons,
  evaluateRule,
  refreshMonitoring,
} from './rule-engine.js';
import { DEMO_SCENARIOS } from './seed.js';

const MAX_EVENTS = 240;
const MAX_NOTIFICATIONS = 240;
const MAX_TIMELINE = 24;
const QUOTE_TIMEOUT_MS = 12_000;
const QUOTE_CONCURRENCY = 3;

/** Run async work with a small concurrency cap so vendor APIs are not flooded. */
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

/** Bound one provider call so a hung vendor cannot freeze the scheduler. */
function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} 超时`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function isQuoteSane(quote, stock) {
  if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) return false;
  if (!Number.isFinite(quote.prevClose) || quote.prevClose <= 0) return false;
  if (!Number.isFinite(quote.changePct)) return false;
  const limitPct = limitRatioFor(stock.board, stock.name) * 100;
  if (Math.abs(quote.changePct) > limitPct + 1.5) return false;
  return true;
}

function analysisSkipped(reason) {
  return {
    status: 'skipped',
    provider: 'none',
    model: null,
    summary: null,
    points: [],
    risk: null,
    reason,
    generatedAt: null,
  };
}

/**
 * The AI policy is applied after the event exists. It can only decide whether
 * to narrate, never whether the event should exist.
 */
function decideAnalysis(state, event, stock) {
  const mode = state.settings.aiMode;
  if (mode === 'every') return { analyze: true, reason: null };
  if (mode === 'important_only') {
    return event.level >= 2
      ? { analyze: true, reason: null }
      : { analyze: false, reason: '按“仅重要事件分析”策略跳过：本次为关注级别。' };
  }
  const prior = state.events.find(
    (item) => item.id !== event.id
      && item.tradeDate === event.tradeDate
      && item.code === stock.code
      && (item.analysis?.status === 'ready' || item.analysis?.status === 'fallback' || item.analysis?.status === 'pending'),
  );
  if (prior) {
    return {
      analyze: false,
      reason: prior.analysis?.status === 'pending'
        ? '按“每只股票每天首次触发分析”策略跳过：该股票今日的分析正在进行。'
        : '按“每只股票每天首次触发分析”策略跳过：今日已生成过该股票的 AI 分析。',
    };
  }
  return { analyze: true, reason: null };
}

/**
 * Create the monitor controller. It owns quote polling, alert creation, dedup,
 * notification generation, and the background AI queue.
 */
export function createMonitor({ getState, getProvider, save, analyzeEvent, analyzeStock, notifyEvent = null }) {
  const analyzing = new Set();

  function state() {
    return getState();
  }

  function refreshPool() {
    const current = state();
    const monitored = refreshMonitoring(current.stocks, current.poolRules);
    current.monitor.enabled = current.settings.monitorEnabled;
    return monitored;
  }

  function pushTimeline(stock, entry) {
    stock.timeline.unshift(entry);
    if (stock.timeline.length > MAX_TIMELINE) stock.timeline.length = MAX_TIMELINE;
  }

  function eventInstant(tradeDate, minute, now, simulated) {
    if (!simulated) return now.toISOString();
    return new Date(`${tradeDate}T${formatHHMM(minute)}:00+08:00`).toISOString();
  }

  async function createAlert(stock, rule, ruleEvaluation, { tradeDate, minute, now, simulated }) {
    const current = state();
    const level = rule.level || 1;
    const dedupKey = buildDedupKey({ tradeDate, code: stock.code, ruleId: rule.id, level });
    if (current.events.some((event) => event.dedupKey === dedupKey)) {
      return { created: false, reason: 'duplicate' };
    }
    const triggeredAt = eventInstant(tradeDate, minute, now, simulated);
    const { reasons } = buildTriggerReasons({
      stock,
      poolRules: current.poolRules,
      ruleEvaluation,
      minute,
      settings: current.settings,
      tradeDate,
    });
    const event = {
      id: `evt_${tradeDate}_${stock.code}_${rule.id}_L${level}`,
      dedupKey,
      tradeDate,
      code: stock.code,
      name: stock.name,
      ruleId: rule.id,
      ruleName: rule.name,
      level,
      levelLabel: level === 3 ? '强烈' : level === 2 ? '重要' : '关注',
      triggeredAt,
      minute,
      price: stock.quote.price,
      changePct: stock.quote.changePct,
      snapshot: {
        marketCap: stock.fundamentals.marketCap,
        dividendYield: stock.fundamentals.dividendYield,
        peTtm: stock.fundamentals.peTtm,
        volumeRatio: stock.quote.volumeRatio,
        amount: stock.quote.amount,
        turnoverRate: stock.quote.turnoverRate,
        limitUp1m: stock.limitStats.m1.up,
        limitDown1m: stock.limitStats.m1.down,
      },
      reasons,
      analysis: null,
      read: false,
      simulated: Boolean(simulated),
    };
    const decision = decideAnalysis(current, event, stock);
    if (decision.analyze) {
      event.analysis = {
        status: 'pending',
        provider: null,
        model: null,
        summary: null,
        points: [],
        risk: null,
        reason: null,
        generatedAt: null,
      };
    } else {
      event.analysis = analysisSkipped(decision.reason);
    }

    current.events.unshift(event);
    current.events = current.events
      .sort((left, right) => right.triggeredAt.localeCompare(left.triggeredAt))
      .slice(0, MAX_EVENTS);

    current.notifications.unshift({
      id: `ntf_${event.id}`,
      eventId: event.id,
      code: stock.code,
      name: stock.name,
      title: `${stock.name} 触发「${rule.name}」`,
      body: `现价 ${stock.quote.price.toFixed(2)} 元，涨幅 ${stock.quote.changePct >= 0 ? '+' : ''}${stock.quote.changePct.toFixed(2)}%，${event.levelLabel}级别播报。`,
      level,
      createdAt: triggeredAt,
      read: false,
    });
    current.notifications = current.notifications.slice(0, MAX_NOTIFICATIONS);

    pushTimeline(stock, {
      id: `tl_${event.id}`,
      at: triggeredAt,
      type: 'event',
      title: `触发「${rule.name}」`,
      text: `价格 ${stock.quote.price.toFixed(2)} 元，涨幅 ${stock.quote.changePct.toFixed(2)}%，量比 ${stock.quote.volumeRatio.toFixed(2)}。`,
      eventId: event.id,
    });

    if (decision.analyze) {
      queueAnalysis(event, stock);
    }
    if (notifyEvent) {
      Promise.resolve()
        .then(() => notifyEvent(event, stock, current))
        .catch((error) => console.warn('[ashare-broadcast] external notification failed:', error && error.message));
    }
    return { created: true, event };
  }

  function queueAnalysis(event, stock) {
    if (analyzing.has(event.id)) return;
    analyzing.add(event.id);
    void (async () => {
      try {
        const current = state();
        const result = await analyzeEvent({ event, stock, state: current, settings: current.settings });
        event.analysis = result;
        if (result.status === 'ready' || result.status === 'fallback') {
          pushTimeline(stock, {
            id: `tl_ai_${event.id}`,
            at: new Date().toISOString(),
            type: 'ai',
            title: result.provider === 'deepseek' ? 'DeepSeek 解读' : 'AI 摘要（本地）',
            text: result.summary,
            eventId: event.id,
          });
        }
        current.updatedAt = new Date().toISOString();
        await save();
      } catch (error) {
        console.warn('[ashare-broadcast] analysis task failed:', error && error.message);
        event.analysis = {
          status: 'fallback',
          provider: 'local',
          model: 'local-template',
          summary: 'AI 分析暂时不可用，但播报与规则判断不受影响。请稍后在股票详情中重试。',
          points: [],
          risk: 'AI 服务异常，本条播报仅包含程序化行情与触发原因。',
          reason: error && error.message,
          generatedAt: new Date().toISOString(),
        };
        await save().catch(() => {});
      } finally {
        analyzing.delete(event.id);
      }
    })();
  }

  /** Update quotes for every monitored stock, optionally evaluating rules. */
  async function tick({ demo = false, evaluate = true, now = new Date(), source = 'manual' } = {}) {
    const current = state();
    refreshPool();
    const provider = getProvider();
    const tradeDate = dateKeyOf(now);
    let minute = minuteOfDay(now);
    if (demo) {
      minute = 14 * 60 + Math.min(59, (current.monitor.demoStep || 0) * 3);
    }
    const result = {
      at: now.toISOString(),
      source,
      demo,
      evaluated: evaluate,
      quotes: 0,
      created: 0,
      suppressed: 0,
      errors: [],
    };
    const freshCodes = new Set();
    const toleranceSeconds = Math.max(0, Number(current.settings.quoteDelayToleranceSeconds) || 0);

    const monitoredUniverse = current.stocks.filter((stock) => stock.monitoring);
    const canBatch = typeof provider.get_realtime_quotes === 'function';
    let batchQuotes = null;
    let batchError = null;
    if (canBatch && monitoredUniverse.length > 0) {
      try {
        batchQuotes = await withTimeout(
          provider.get_realtime_quotes(monitoredUniverse.map((stock) => stock.code), {
            now,
            dateKey: tradeDate,
            minute,
          }),
          Math.max(QUOTE_TIMEOUT_MS, 25_000),
          '批量行情',
        );
      } catch (error) {
        batchError = error;
      }
    }
    const outcomes = await mapLimit(monitoredUniverse, QUOTE_CONCURRENCY, async (stock) => {
      try {
        let quote;
        if (batchQuotes) {
          quote = batchQuotes.get(stock.code);
          if (!quote) throw new Error('批量行情未返回该股票');
        } else if (batchError) {
          throw new Error(`批量行情失败：${batchError.message}`);
        } else {
          quote = await withTimeout(
            provider.get_realtime_quote(stock.code, {
              stock,
              now,
              dateKey: tradeDate,
              minute,
            }),
            QUOTE_TIMEOUT_MS,
            stock.code,
          );
        }
        if (!isQuoteSane(quote, stock)) {
          return { stock, error: `${stock.code} 行情价格异常，已跳过` };
        }
        if (quote.suspended === true || Number(quote.amount) === 0) {
          return { stock, error: `${stock.code} 停牌或无成交，已跳过` };
        }
        const updatedAt = quote.updatedAt ? new Date(quote.updatedAt).getTime() : now.getTime();
        if (Number.isFinite(updatedAt) && now.getTime() - updatedAt > (toleranceSeconds + 5) * 1000) {
          return { stock, error: `${stock.code} 行情延迟超过 ${toleranceSeconds} 秒，已跳过` };
        }
        return { stock, quote };
      } catch (error) {
        return { stock, error: `${stock.code} 行情获取失败：${error && error.message}` };
      }
    });

    for (const outcome of outcomes) {
      if (outcome.error) {
        result.errors.push(outcome.error);
        continue;
      }
      const { stock, quote } = outcome;
      const { fundamentals, limitStats, industry, ...quoteFields } = quote;
      stock.quote = { ...stock.quote, ...quoteFields, simulated: false };
      if (Number(quote.prevClose) > 0) stock.prevClose = quote.prevClose;
      if (fundamentals) stock.fundamentals = { ...stock.fundamentals, ...fundamentals };
      if (limitStats) stock.limitStats = limitStats;
      if (industry) stock.industry = industry;
      stock.quote.updatedAt = now.toISOString();
      stock.updatedAt = now.toISOString();
      if (typeof provider.sparkFor === 'function') {
        stock.spark = provider.sparkFor(stock, { dateKey: tradeDate, minute });
      } else {
        stock.spark = [...(stock.spark || []).slice(-39), stock.quote.price];
      }
      freshCodes.add(stock.code);
      result.quotes += 1;
    }

    // Real quotes can change market cap / dividend yield, so pool membership
    // is recomputed before any monitor rule is evaluated.
    refreshPool();
    const monitored = current.stocks.filter((stock) => stock.monitoring);

    if (demo) {
      const scenario = DEMO_SCENARIOS[(current.monitor.demoStep || 0) % DEMO_SCENARIOS.length];
      current.monitor.demoStep = (current.monitor.demoStep || 0) + 1;
      const stock = current.stocks.find((item) => item.code === scenario.code);
      if (stock && stock.monitoring) {
        const price = round2(stock.prevClose * (1 + scenario.changePct / 100));
        stock.quote = {
          ...stock.quote,
          price,
          prevClose: stock.prevClose,
          open: round2(stock.prevClose * (1 + (stock.openGapPct || 0) / 100)),
          high: round2(Math.max(price, stock.quote?.high || price) * 1.002),
          low: round2(Math.min(price, stock.quote?.low || price) * 0.997),
          changePct: round2(scenario.changePct),
          amount: round2(Number(stock.baseAmount || 8) * 0.86),
          turnoverRate: round2(Number(stock.baseTurnover || 1) * 0.9),
          volumeRatio: round2(scenario.volumeRatio || 1.65),
          amplitude: round2(Math.abs(scenario.changePct) + 1.1),
          updatedAt: now.toISOString(),
          tradeDate,
          minute,
          simulated: true,
        };
        stock.spark = [...(stock.spark || []).slice(-39), price];
        freshCodes.add(stock.code);
      }
    }

    if (evaluate) {
      for (const stock of monitored) {
        if (!stock.monitoring) continue;
        if (!freshCodes.has(stock.code)) continue;
        for (const rule of current.monitorRules) {
          if (rule.enabled === false) continue;
          const start = parseHHMM(rule.window?.start || current.settings.startTime) ?? 840;
          const end = parseHHMM(rule.window?.end || current.settings.endTime) ?? 900;
          if (!demo && (minute < start || minute >= end)) continue;
          const evaluation = evaluateRule(rule, stock);
          if (!evaluation.passed) continue;
          const alert = await createAlert(stock, rule, evaluation, { tradeDate, minute, now, simulated: demo });
          if (alert.created) result.created += 1;
          else result.suppressed += 1;
        }
      }
    }

    current.monitor.enabled = current.settings.monitorEnabled;
    current.monitor.lastTickAt = now.toISOString();
    current.monitor.ticks = (current.monitor.ticks || 0) + 1;
    current.monitor.lastResult = result;
    current.monitor.lastError = result.errors.length > 0 ? result.errors[0] : null;
    if (!evaluate) {
      current.monitor.lastQuoteAt = now.toISOString();
      current.monitor.lastQuoteResult = result;
    }
    current.updatedAt = now.toISOString();
    await save();
    return result;
  }

  /** Refresh quotes without evaluating rules, used after switching data sources. */
  async function refreshQuotes({ now = new Date() } = {}) {
    return tick({ now, evaluate: false, source: 'refresh' });
  }

  /** Called by the host scheduler; never overlaps a due pass. */
  let inFlight = false;
  async function tickIfDue(now = new Date()) {
    const current = state();
    if (inFlight) return { skipped: 'in-flight' };
    if (!current.settings.monitorEnabled) return { skipped: 'disabled' };
    const phase = marketPhase(now, { ...current.settings, enabled: current.settings.monitorEnabled });
    if (phase !== 'monitoring') return { skipped: phase };
    const interval = Math.max(15, Number(current.settings.intervalSeconds) || 60) * 1000;
    const last = current.monitor.lastTickAt ? new Date(current.monitor.lastTickAt).getTime() : 0;
    if (last > 0 && now.getTime() - last < interval - 750) return { skipped: 'not-due' };
    inFlight = true;
    try {
      return await tick({ now, source: 'scheduler' });
    } finally {
      inFlight = false;
    }
  }

  /** Retry analyses left pending by a restart. */
  async function recoverPendingAnalyses() {
    const current = state();
    for (const event of current.events) {
      if (event.analysis?.status !== 'pending') continue;
      const stock = current.stocks.find((item) => item.code === event.code);
      if (stock) queueAnalysis(event, stock);
    }
  }

  /** On-demand analysis from the drawer. */
  async function analyzeOne(code, eventId = null) {
    const current = state();
    const stock = current.stocks.find((item) => item.code === code);
    if (!stock) return { ok: false, error: '股票不存在' };
    const event = eventId
      ? current.events.find((item) => item.id === eventId)
      : current.events.find((item) => item.code === code && item.tradeDate === current.tradeDate);
    const result = event
      ? await analyzeEvent({ event, stock, state: current, settings: current.settings })
      : await analyzeStock({ stock, state: current, settings: current.settings });
    if (event) {
      event.analysis = result;
    } else {
      stock.latestAnalysis = result;
    }
    if (result.status === 'ready' || result.status === 'fallback') {
      pushTimeline(stock, {
        id: `tl_ai_manual_${Date.now()}`,
        at: new Date().toISOString(),
        type: 'ai',
        title: result.provider === 'deepseek' ? 'DeepSeek 解读' : 'AI 摘要（本地）',
        text: result.summary,
        eventId: event?.id || null,
      });
    }
    current.updatedAt = new Date().toISOString();
    await save();
    return { ok: true, analysis: result };
  }

  return {
    tick,
    tickIfDue,
    refreshQuotes,
    recoverPendingAnalyses,
    analyzeOne,
    refreshPool,
    get pendingAnalyses() {
      return analyzing.size;
    },
  };
}

/** Install the 15-second scheduler heartbeat, cleaned up with the plugin context. */
export function startScheduler({ ctx, monitor, review, intervalMs = 15_000 }) {
  return ctx.effect(() => {
    const run = () => {
      monitor.tickIfDue().catch((error) => {
        console.warn('[ashare-broadcast] scheduler tick failed:', error && error.message);
      });
      if (review) {
        review.tickIfDue().catch((error) => {
          console.warn('[ashare-broadcast] review scheduler failed:', error && error.message);
        });
      }
    };
    const timer = setInterval(run, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    const warmup = setTimeout(run, 3_000);
    if (typeof warmup.unref === 'function') warmup.unref();
    return () => {
      clearInterval(timer);
      clearTimeout(warmup);
    };
  }, 'ashare-broadcast: monitor scheduler');
}

/** Time-of-day label used in UI health responses. */
export function monitorSnapshot(state, now = new Date()) {
  const current = state;
  const phase = marketPhase(now, { ...current.settings, enabled: current.settings.monitorEnabled });
  const interval = Math.max(15, Number(current.settings.intervalSeconds) || 60);
  const last = current.monitor.lastTickAt ? new Date(current.monitor.lastTickAt) : null;
  return {
    phase,
    running: phase === 'monitoring' && current.settings.monitorEnabled,
    enabled: current.settings.monitorEnabled,
    ticks: current.monitor.ticks || 0,
    lastTickAt: current.monitor.lastTickAt,
    nextTickAt: last ? new Date(last.getTime() + interval * 1000).toISOString() : null,
    lastResult: current.monitor.lastResult,
    lastError: current.monitor.lastError,
    tradeDate: current.tradeDate,
    serverTime: now.toISOString(),
    timeLabel: timeKeyOf(now),
    intervalSeconds: interval,
    demoStep: current.monitor.demoStep || 0,
  };
}
