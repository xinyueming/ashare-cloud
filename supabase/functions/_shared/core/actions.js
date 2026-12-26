/**
 * Whitelisted state mutations.
 *
 * The HTTP layer never merges a client document into state. Every accepted
 * action has an explicit handler with its own validation and result shape.
 */

import { aiStatus, testConnection } from './ai.js';
import { dateKeyOf, minuteOfDay } from './market.js';
import { applyMarketScan, scanMarket } from './market-sync.js';
import { createProvider } from './provider.js';
import { runReview } from './review.js';
import {
  normalizeRule,
  refreshMonitoring,
  validateRule,
} from './rule-engine.js';
import {
  buildSeed,
  buildTimeline,
  createStockFromCatalog,
} from './seed.js';
import { clearApiKey, writeApiKey } from './store.js';

const CODE_PATTERN = /^\d{6}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const result = [];
  for (const tag of tags) {
    const value = String(tag || '').trim().slice(0, 10);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
    if (result.length >= 6) break;
  }
  return result;
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function parseImportText(text) {
  const codes = [];
  const seen = new Set();
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/\b(\d{6})\b/);
    if (!match) continue;
    const code = match[1];
    if (seen.has(code)) continue;
    seen.add(code);
    codes.push(code);
  }
  return codes;
}

export function createActions({ getState, getProvider, catalog, save, monitor, now = () => new Date(), feishu = null, notifyReview = null }) {
  function state() {
    return getState();
  }

  async function finish(current, result = null) {
    current.updatedAt = now().toISOString();
    refreshMonitoring(current.stocks, current.poolRules);
    current.monitor.enabled = current.settings.monitorEnabled;
    await save();
    return { ok: true, result };
  }

  async function addFromCatalog(current, code, options = {}) {
    let entry = catalog.get(code);
    const activeProvider = getProvider();
    const liveMode = activeProvider?.describe?.().mode === 'live';
    if (!entry || liveMode) {
      try {
        const fetched = await activeProvider.get_stock_basic(code);
        if (fetched) entry = fetched;
      } catch (error) {
        if (!entry) return { ok: false, error: `未找到股票代码 ${code}：${error?.message || '数据源查询失败'}` };
      }
    }
    if (!entry) return { ok: false, error: `未找到股票代码 ${code}` };
    const existing = current.stocks.find((stock) => stock.code === code);
    if (existing) {
      if (!existing.deleted) return { ok: false, error: `${existing.name}（${code}）已在股票池中` };
      existing.deleted = false;
      existing.excluded = false;
      existing.origin = 'manual';
      existing.tags = cleanTags([...(existing.tags || []), ...(options.tags || [])]);
      existing.note = options.note || existing.note;
      existing.updatedAt = now().toISOString();
      existing.timeline.unshift({
        id: `tl_restore_${Date.now()}`,
        at: now().toISOString(),
        type: 'event',
        title: '恢复到股票池',
        text: '通过添加股票恢复，来源标记为人工添加。',
      });
      return { ok: true, code, restored: true };
    }
    const stock = createStockFromCatalog(entry, current.tradeDate, now());
    stock.tags = cleanTags([...(options.tags || []), ...(stock.tags || [])]);
    if (options.note) stock.note = cleanText(options.note, 240);
    stock.timeline = buildTimeline(stock, current.tradeDate);
    stock.timeline.unshift({
      id: `tl_add_${Date.now()}`,
      at: now().toISOString(),
      type: 'event',
      title: '加入股票池',
      text: '人工添加，默认进入实时监控池。',
    });
    current.stocks.push(stock);
    return { ok: true, code, added: true };
  }

  function findStock(current, code) {
    return current.stocks.find((stock) => stock.code === code);
  }

  async function run(action) {
    const current = state();
    const type = action?.type;
    const payload = action?.payload && typeof action.payload === 'object' ? action.payload : {};
    if (typeof type !== 'string') return { ok: false, error: '缺少 action.type' };

    try {
      switch (type) {
        case 'refresh': {
          return finish(current, { refreshed: true });
        }

        case 'add_stock': {
          const code = String(payload.code || '').trim();
          if (!CODE_PATTERN.test(code)) return { ok: false, error: '股票代码必须是 6 位数字' };
          const result = await addFromCatalog(current, code, {
            tags: payload.tags,
            note: payload.note,
          });
          if (!result.ok) return result;
          return finish(current, result);
        }

        case 'import_stocks': {
          const codes = parseImportText(payload.text);
          if (codes.length === 0) return { ok: false, error: '没有识别到 6 位股票代码' };
          if (codes.length > 100) return { ok: false, error: '单次最多导入 100 只股票' };
          const added = [];
          const skipped = [];
          const errors = [];
          for (const code of codes) {
            const result = await addFromCatalog(current, code, { tags: ['导入'] });
            if (result.ok) added.push(code);
            else if (result.error && result.error.includes('已在股票池')) skipped.push(code);
            else errors.push(`${code}：${result.error}`);
          }
          return finish(current, { added, skipped, errors });
        }

        case 'update_stock': {
          const stock = findStock(current, String(payload.code || ''));
          if (!stock) return { ok: false, error: '股票不存在' };
          if (payload.tags != null) stock.tags = cleanTags(payload.tags);
          if (payload.note != null) stock.note = cleanText(payload.note, 240);
          if (payload.exclusionReason != null) stock.exclusionReason = cleanText(payload.exclusionReason, 100);
          stock.updatedAt = now().toISOString();
          return finish(current, { code: stock.code });
        }

        case 'delete_stock': {
          const stock = findStock(current, String(payload.code || ''));
          if (!stock) return { ok: false, error: '股票不存在' };
          if (stock.deleted) return { ok: false, error: '股票已在已删除列表' };
          stock.deleted = true;
          stock.excluded = false;
          stock.monitoring = false;
          stock.updatedAt = now().toISOString();
          stock.timeline.unshift({
            id: `tl_delete_${Date.now()}`,
            at: now().toISOString(),
            type: 'event',
            title: '从股票池删除',
            text: '软删除，可从“已删除”状态恢复。',
          });
          return finish(current, { code: stock.code, deleted: true });
        }

        case 'restore_stock': {
          const stock = findStock(current, String(payload.code || ''));
          if (!stock) return { ok: false, error: '股票不存在' };
          stock.deleted = false;
          stock.excluded = false;
          stock.origin = 'manual';
          stock.updatedAt = now().toISOString();
          stock.timeline.unshift({
            id: `tl_restore_${Date.now()}`,
            at: now().toISOString(),
            type: 'event',
            title: '恢复到股票池',
            text: '恢复后按人工添加处理，进入监控池。',
          });
          return finish(current, { code: stock.code, restored: true });
        }

        case 'exclude_stock': {
          const stock = findStock(current, String(payload.code || ''));
          if (!stock) return { ok: false, error: '股票不存在' };
          if (stock.deleted) return { ok: false, error: '请先恢复已删除的股票' };
          stock.excluded = true;
          stock.monitoring = false;
          stock.exclusionReason = cleanText(payload.reason, 100) || '人工排除';
          stock.updatedAt = now().toISOString();
          stock.timeline.unshift({
            id: `tl_exclude_${Date.now()}`,
            at: now().toISOString(),
            type: 'event',
            title: '加入人工排除名单',
            text: stock.exclusionReason,
          });
          return finish(current, { code: stock.code, excluded: true });
        }

        case 'unexclude_stock': {
          const stock = findStock(current, String(payload.code || ''));
          if (!stock) return { ok: false, error: '股票不存在' };
          stock.excluded = false;
          stock.exclusionReason = '';
          stock.updatedAt = now().toISOString();
          stock.timeline.unshift({
            id: `tl_unexclude_${Date.now()}`,
            at: now().toISOString(),
            type: 'event',
            title: '取消人工排除',
            text: '重新参与自动筛选与实时监控判定。',
          });
          return finish(current, { code: stock.code, excluded: false });
        }

        case 'save_pool_rule':
        case 'save_monitor_rule': {
          const kind = type === 'save_pool_rule' ? 'pool' : 'monitor';
          const raw = payload.rule;
          const error = validateRule(raw);
          if (error) return { ok: false, error };
          if (kind === 'monitor') {
            const start = raw.window?.start || '14:00';
            const end = raw.window?.end || '15:00';
            if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end)) {
              return { ok: false, error: '监控时段格式无效' };
            }
            if (start >= end) return { ok: false, error: '监控开始时间必须早于结束时间' };
          }
          const rule = normalizeRule(raw, kind);
          if (kind === 'monitor' && !raw.window) rule.window = { start: '14:00', end: '15:00' };
          const list = kind === 'pool' ? current.poolRules : current.monitorRules;
          if (!rule.id || rule.id.length > 64) return { ok: false, error: '规则 ID 无效' };
          const index = list.findIndex((item) => item.id === rule.id);
          if (index >= 0) {
            list[index] = { ...list[index], ...rule, createdAt: list[index].createdAt };
          } else {
            if (list.length >= 20) return { ok: false, error: '规则数量已达上限（20 条）' };
            list.push({ ...rule, createdAt: now().toISOString() });
          }
          return finish(current, { id: rule.id, kind });
        }

        case 'toggle_rule': {
          const kind = payload.kind === 'pool' ? 'pool' : 'monitor';
          const list = kind === 'pool' ? current.poolRules : current.monitorRules;
          const rule = list.find((item) => item.id === payload.id);
          if (!rule) return { ok: false, error: '规则不存在' };
          rule.enabled = Boolean(payload.enabled);
          rule.updatedAt = now().toISOString();
          return finish(current, { id: rule.id, enabled: rule.enabled });
        }

        case 'delete_rule': {
          const kind = payload.kind === 'pool' ? 'pool' : 'monitor';
          const list = kind === 'pool' ? current.poolRules : current.monitorRules;
          const index = list.findIndex((item) => item.id === payload.id);
          if (index < 0) return { ok: false, error: '规则不存在' };
          list.splice(index, 1);
          return finish(current, { id: payload.id, deleted: true });
        }

        case 'save_settings': {
          const patch = payload.settings && typeof payload.settings === 'object' ? payload.settings : {};
          const next = { ...current.settings };
          if (patch.monitorEnabled != null) next.monitorEnabled = Boolean(patch.monitorEnabled);
          if (patch.autoStart != null) next.autoStart = Boolean(patch.autoStart);
          if (patch.reviewEnabled != null) next.reviewEnabled = Boolean(patch.reviewEnabled);
          if (patch.feishuEnabled != null) next.feishuEnabled = Boolean(patch.feishuEnabled);
          if (patch.feishuNotifyEvents != null) next.feishuNotifyEvents = Boolean(patch.feishuNotifyEvents);
          if (patch.feishuNotifyReviews != null) next.feishuNotifyReviews = Boolean(patch.feishuNotifyReviews);
          if (patch.startTime != null) {
            if (!TIME_PATTERN.test(patch.startTime)) return { ok: false, error: '开始时间格式无效' };
            next.startTime = patch.startTime;
          }
          if (patch.endTime != null) {
            if (!TIME_PATTERN.test(patch.endTime)) return { ok: false, error: '结束时间格式无效' };
            next.endTime = patch.endTime;
          }
          if (next.startTime >= next.endTime) return { ok: false, error: '监控开始时间必须早于结束时间' };
          if (patch.intervalSeconds != null) {
            const value = Number(patch.intervalSeconds);
            if (!Number.isFinite(value) || value < 15 || value > 600) {
              return { ok: false, error: '行情间隔需在 15～600 秒之间' };
            }
            next.intervalSeconds = Math.round(value);
          }
          if (patch.aiMode != null) {
            if (!['every', 'first_per_day', 'important_only'].includes(patch.aiMode)) {
              return { ok: false, error: 'AI 分析模式无效' };
            }
            next.aiMode = patch.aiMode;
          }
          if (patch.aiModel != null) {
            const model = String(patch.aiModel).trim();
            if (!['deepseek-chat', 'deepseek-reasoner'].includes(model)) {
              return { ok: false, error: '不支持的 DeepSeek 模型' };
            }
            next.aiModel = model;
          }
          if (patch.inAppNotify != null) next.inAppNotify = Boolean(patch.inAppNotify);
          if (patch.desktopNotify != null) next.desktopNotify = Boolean(patch.desktopNotify);
          if (patch.desktopPermission != null) {
            if (!['default', 'granted', 'denied'].includes(patch.desktopPermission)) {
              return { ok: false, error: '通知权限状态无效' };
            }
            next.desktopPermission = patch.desktopPermission;
          }
          if (patch.quoteDelayToleranceSeconds != null) {
            const value = Number(patch.quoteDelayToleranceSeconds);
            if (!Number.isFinite(value) || value < 0 || value > 600) {
              return { ok: false, error: '行情延迟容忍需在 0～600 秒之间' };
            }
            next.quoteDelayToleranceSeconds = Math.round(value);
          }
          if (patch.provider != null) {
            if (!['mock', 'eastmoney'].includes(patch.provider)) {
              return { ok: false, error: '不支持的数据源' };
            }
            next.provider = patch.provider;
          }
          const providerChanged = next.provider !== current.settings.provider;
          const switchingToLive = current.settings.provider === 'mock' && next.provider !== 'mock';
          if (switchingToLive) {
            // Demo broadcasts and AI text describe mock prices; do not mix them
            // with a live feed after the user explicitly switches data sources.
            current.events = [];
            current.notifications = [];
            for (const stock of current.stocks) {
              stock.timeline = [];
              stock.latestAnalysis = null;
            }
          }
          current.settings = next;
          current.monitor.enabled = next.monitorEnabled;
          const completed = await finish(current, { settings: next });
          if (providerChanged) {
            try {
              const refresh = await monitor.refreshQuotes();
              completed.result.refresh = refresh;
              if (switchingToLive) {
                const at = now().toISOString();
                const label = next.provider === 'eastmoney' ? '东方财富' : next.provider;
                for (const stock of current.stocks) {
                  stock.timeline = [{
                    id: `tl_source_${stock.code}_${Date.now()}`,
                    at,
                    type: 'price',
                    title: '切换实时行情',
                    text: `数据源切换为${label}，最新价 ${stock.quote?.price ?? '—'} 元，涨跌幅 ${stock.quote?.changePct ?? '—'}%。`,
                  }];
                }
                current.updatedAt = at;
                await save();
              }
            } catch (error) {
              completed.result.refresh = { errors: [error?.message || '行情刷新失败'] };
            }
          }
          return completed;
        }

        case 'save_ai_key': {
          const key = String(payload.key || '').trim();
          if (key.length < 8) return { ok: false, error: 'API Key 长度不足' };
          await writeApiKey(key);
          return { ok: true, result: await aiStatus() };
        }

        case 'clear_ai_key': {
          await clearApiKey();
          return { ok: true, result: await aiStatus() };
        }

        case 'test_ai': {
          const result = await testConnection(current.settings);
          return { ok: true, result };
        }

        case 'test_provider': {
          const name = String(payload.provider || current.settings.provider || 'eastmoney');
          if (!['mock', 'eastmoney'].includes(name)) {
            return { ok: true, result: { ok: false, error: '不支持的数据源' } };
          }
          const code = String(payload.code || '600519').trim();
          if (!CODE_PATTERN.test(code)) {
            return { ok: true, result: { ok: false, error: '测试代码必须是 6 位数字' } };
          }
          const started = Date.now();
          try {
            const testProvider = createProvider({ name, catalog });
            const stock = current.stocks.find((item) => item.code === code);
            const nowDate = now();
            const quote = await testProvider.get_realtime_quote(code, {
              stock,
              now: nowDate,
              dateKey: dateKeyOf(nowDate),
              minute: minuteOfDay(nowDate),
            });
            return {
              ok: true,
              result: {
                ok: true,
                provider: name,
                latencyMs: Date.now() - started,
                sample: {
                  code,
                  name: quote.name || stock?.name || code,
                  price: quote.price,
                  changePct: quote.changePct,
                  marketCap: quote.fundamentals?.marketCap,
                  dividendYield: quote.fundamentals?.dividendYield,
                  peTtm: quote.fundamentals?.peTtm,
                  pb: quote.fundamentals?.pb,
                  roe: quote.fundamentals?.roe,
                  limitStats: quote.limitStats || null,
                },
              },
            };
          } catch (error) {
            return {
              ok: true,
              result: { ok: false, error: error?.message || '数据源连接失败', latencyMs: Date.now() - started },
            };
          }
        }

        case 'refresh_quotes': {
          try {
            const result = await monitor.refreshQuotes();
            return { ok: true, result };
          } catch (error) {
            return { ok: false, error: error?.message || '行情刷新失败' };
          }
        }

        case 'sync_market': {
          const scan = await scanMarket({
            state: current,
            provider: getProvider(),
            maxAdd: Number(payload.maxAdd) || 60,
            now: now(),
          });
          if (payload.preview) {
            return {
              ok: true,
              result: {
                preview: true,
                ...scan.snapshot,
                matchedNew: scan.matchedNew,
                matchedExisting: scan.matchedExisting,
                candidates: scan.candidates,
                limit: scan.limit,
                skippedExcluded: scan.skippedExcluded,
                skippedDeleted: scan.skippedDeleted,
                skippedManual: scan.skippedManual,
                ruleNames: scan.ruleNames,
                unsupportedFields: scan.unsupportedFields,
              },
            };
          }
          const summary = applyMarketScan({ state: current, scan, now: now() });
          current.updatedAt = now().toISOString();
          await save();
          return { ok: true, result: summary };
        }

        case 'run_review': {
          const review = await runReview({
            state: current,
            provider: getProvider(),
            targetDate: payload.targetDate,
            trigger: 'manual',
            now: now(),
          });
          await save();
          if (notifyReview) {
            await notifyReview(review).catch((error) => {
              console.warn('[ashare-broadcast] manual review notification failed:', error && error.message);
            });
          }
          return { ok: true, result: review };
        }

        case 'save_feishu_config': {
          if (!feishu) return { ok: false, error: '飞书通知服务未初始化' };
          const status = await feishu.configure({
            webhook: payload.webhook,
            secret: payload.secret,
            clearSecret: Boolean(payload.clearSecret),
          });
          return finish(current, { feishu: status });
        }

        case 'test_feishu': {
          if (!feishu) return { ok: false, error: '飞书通知服务未初始化' };
          const delivery = await feishu.test();
          return finish(current, { delivery, feishu: feishu.status() });
        }

        case 'clear_feishu': {
          if (!feishu) return { ok: false, error: '飞书通知服务未初始化' };
          const status = await feishu.clear();
          return finish(current, { cleared: true, feishu: status });
        }

        case 'mark_read': {
          const ids = Array.isArray(payload.ids) ? new Set(payload.ids.map(String)) : null;
          for (const notification of current.notifications) {
            if (!ids || ids.has(notification.id) || ids.has(notification.eventId)) notification.read = true;
          }
          for (const event of current.events) {
            if (!ids || ids.has(event.id)) event.read = true;
          }
          return finish(current, { marked: ids ? ids.size : 'all' });
        }

        case 'mark_all_read': {
          for (const notification of current.notifications) notification.read = true;
          for (const event of current.events) event.read = true;
          return finish(current, { marked: 'all' });
        }

        case 'tick_demo': {
          const result = await monitor.tick({ demo: true, source: 'demo' });
          return { ok: true, result };
        }

        case 'tick_now': {
          const result = await monitor.tick({ demo: false, source: 'manual' });
          return { ok: true, result };
        }

        case 'analyze_stock': {
          const code = String(payload.code || '');
          const stock = findStock(current, code);
          if (!stock) return { ok: false, error: '股票不存在' };
          const result = await monitor.analyzeOne(code, payload.eventId || null);
          return result.ok ? { ok: true, result: result.analysis } : result;
        }

        case 'reset_demo': {
          const seed = buildSeed(now());
          Object.assign(current, seed);
          await save();
          return { ok: true, result: { reset: true } };
        }

        default:
          return { ok: false, error: `未知操作：${type}` };
      }
    } catch (error) {
      console.warn('[ashare-broadcast] action failed:', type, error && error.message);
      return { ok: false, error: error?.message || '操作失败' };
    }
  }

  return { run };
}
