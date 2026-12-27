/**
 * Platform-neutral application service.
 *
 * Both the local Node API and the Supabase Edge Function call this module.
 * The only infrastructure difference is the `store` adapter:
 *   - local: JSON file
 *   - cloud: one JSONB row in Postgres with optimistic versioning
 */

import { analyzeEvent, analyzeStock, aiStatus } from './ai.js';
import { createActions } from './actions.js';
import { createFeishuService } from './feishu.js';
import { createMonitor, monitorSnapshot } from './monitor.js';
import { createProvider } from './provider.js';
import { createReviewService } from './review.js';
import { buildCatalog, buildSeed } from './seed.js';
import { buildStockDetail, buildView } from './view.js';
import { dateKeyOf } from './market.js';

export const APP_VERSION = '2.0.0';

export function createAShareService({ store, now = () => new Date(), log = console } = {}) {
  if (!store) throw new Error('createAShareService requires a store adapter');
  const catalog = buildCatalog();
  const providers = {
    mock: createProvider({ name: 'mock', catalog }),
    eastmoney: createProvider({ name: 'eastmoney', catalog }),
  };
  let state = null;
  let initPromise = null;
  const getProvider = () => (state && providers[state.settings?.provider]) || providers.mock;

  const feishu = createFeishuService({
    getState: () => state,
    save: () => store.save(state),
    now,
  });

  const monitor = createMonitor({
    getState: () => state,
    getProvider,
    save: () => store.save(state),
    analyzeEvent,
    analyzeStock,
    notifyEvent: (event, stock) => feishu.sendEvent(event, stock),
  });

  const review = createReviewService({
    getState: () => state,
    getProvider,
    save: () => store.save(state),
    now,
    notifyReview: (reviewResult) => feishu.sendReview(reviewResult),
  });

  const actions = createActions({
    getState: () => state,
    getProvider,
    catalog,
    save: () => store.save(state),
    monitor,
    feishu,
    notifyReview: (reviewResult) => feishu.sendReview(reviewResult),
    now,
  });

  async function ensureState() {
    if (state) return state;
    if (initPromise) return initPromise;
    initPromise = (async () => {
      const loaded = await store.load();
      if (loaded && loaded.version === 1 && Array.isArray(loaded.stocks)) {
        state = loaded;
        const today = dateKeyOf(now());
        let changed = false;
        if (state.tradeDate !== today) {
          state.tradeDate = today;
          state.monitor.lastTickAt = null;
          state.monitor.lastResult = null;
          state.monitor.lastError = null;
          state.monitor.demoStep = 0;
          changed = true;
        }
        if (state.settings && state.settings.autoStart === false && state.settings.monitorEnabled) {
          state.settings.monitorEnabled = false;
          state.monitor.enabled = false;
          changed = true;
        }
        if (state.settings && !['mock', 'eastmoney'].includes(state.settings.provider)) {
          state.settings.provider = 'eastmoney';
          changed = true;
        }
        if (!Array.isArray(state.reviews)) {
          state.reviews = [];
          changed = true;
        }
        if (state.settings && state.settings.reviewEnabled == null) {
          state.settings.reviewEnabled = true;
          changed = true;
        }
        if (state.settings && state.settings.feishuEnabled == null) {
          state.settings.feishuEnabled = false;
          changed = true;
        }
        if (state.settings && state.settings.feishuNotifyEvents == null) {
          state.settings.feishuNotifyEvents = false;
          changed = true;
        }
        if (state.settings && state.settings.feishuNotifyReviews == null) {
          state.settings.feishuNotifyReviews = false;
          changed = true;
        }
        if (changed) {
          state.updatedAt = now().toISOString();
          await store.save(state);
        }
      } else {
        state = buildSeed(now());
        if (state.settings) {
          state.settings.provider = 'eastmoney';
          state.settings.feishuEnabled = false;
          state.settings.feishuNotifyEvents = false;
          state.settings.feishuNotifyReviews = false;
        }
        await store.save(state);
      }
      return state;
    })();
    try {
      return await initPromise;
    } finally {
      initPromise = null;
    }
  }

  async function view() {
    await ensureState();
    await feishu.init();
    const activeProvider = getProvider();
    const built = buildView({
      state,
      catalog,
      providerMeta: activeProvider.describe(),
      ai: await aiStatus(),
      feishu: feishu.status(),
      now: now(),
    });
    return { ...built, cloud: true };
  }

  async function getStock(code) {
    await ensureState();
    const stock = state.stocks.find((item) => item.code === String(code || '').trim());
    if (!stock) return null;
    return buildStockDetail({
      state,
      stock,
      provider: getProvider(),
      now: now(),
    });
  }

  async function runAction(body = {}) {
    await ensureState();
    const result = await actions.run(body);
    if (!result.ok) return result;
    return { ...result, view: await view() };
  }

  async function tickIfDue() {
    await ensureState();
    return monitor.tickIfDue(now());
  }

  async function tickReviewIfDue() {
    await ensureState();
    return review.tickIfDue(now());
  }

  async function refreshQuotes() {
    await ensureState();
    return monitor.refreshQuotes({ now: now() });
  }

  async function recoverPending() {
    await ensureState();
    return monitor.recoverPendingAnalyses();
  }

  async function health() {
    await ensureState();
    await feishu.init();
    const ai = await aiStatus();
    return {
      ok: true,
      name: 'ashare-cloud',
      version: APP_VERSION,
      provider: getProvider().describe(),
      aiConfigured: ai.configured,
      aiSource: ai.source,
      tradeDate: state.tradeDate,
      stocks: state.stocks.length,
      events: state.events.length,
      feishuConfigured: feishu.status().configured,
      monitor: monitorSnapshot(state, now()),
      serverTime: now().toISOString(),
    };
  }

  return {
    ensureState,
    getState: () => state,
    getView: view,
    getStock,
    runAction,
    tickIfDue,
    tickReviewIfDue,
    refreshQuotes,
    recoverPending,
    health,
    log,
  };
}
