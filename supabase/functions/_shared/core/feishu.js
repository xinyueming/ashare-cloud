/**
 * Feishu (Lark) incoming-webhook notifications for the hosted app.
 *
 * The webhook URL and signing secret come from Supabase Edge Secrets. The
 * browser only ever sees a masked URL and booleans.
 */

import { env } from './env.js';

const FEISHU_TZ = 'Asia/Shanghai';
const MAX_TEXT = 1800;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fmtPrice(value) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '—';
}

function fmtPct(value) {
  if (!Number.isFinite(Number(value))) return '—';
  const number = Number(value);
  return `${number > 0 ? '+' : ''}${number.toFixed(2)}%`;
}

function fmtTime(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: FEISHU_TZ,
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
}

function truncate(value, max = MAX_TEXT) {
  const text = String(value || '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function field(label, value, short = true) {
  return {
    is_short: short,
    text: { tag: 'lark_md', content: `**${label}**\n${truncate(value, 300)}` },
  };
}

export function maskWebhook(webhook) {
  if (!webhook) return '';
  try {
    const url = new URL(webhook);
    const token = url.pathname.split('/').filter(Boolean).pop() || '';
    const masked = token.length > 8 ? `${token.slice(0, 4)}••••${token.slice(-4)}` : '••••••••';
    return `${url.origin}/…/hook/${masked}`;
  } catch {
    return '••••••••';
  }
}

export async function feishuSign(secret, timestamp) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${timestamp}\n${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new Uint8Array(0)));
  let binary = '';
  for (const byte of signature) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function buildEventCard(event, stock) {
  const change = Number(event.changePct);
  const level = Number(event.level) || 1;
  const template = level >= 3 ? 'red' : level >= 2 ? 'orange' : change >= 0 ? 'red' : 'green';
  const reasons = (event.reasons || [])
    .filter((reason) => reason.field !== 'pool' && reason.field !== 'time')
    .slice(0, 3)
    .map((reason) => `• ${reason.text}`)
    .join('\n');
  const snapshot = event.snapshot || {};
  return {
    config: { wide_screen_mode: true },
    header: {
      template,
      title: { tag: 'plain_text', content: `A股播报 · ${event.name} ${fmtPct(change)}` },
    },
    elements: [
      {
        tag: 'div',
        fields: [
          field('代码', `${event.code} · ${event.ruleName || '监控规则'}`),
          field('级别', event.levelLabel || `L${level}`),
          field('现价', `${fmtPrice(event.price)} 元`),
          field('涨幅', fmtPct(change)),
          field('触发时间', fmtTime(event.triggeredAt)),
          field('市值 / 量比', `${snapshot.marketCap ?? '—'} 亿 / ${snapshot.volumeRatio ?? '—'}`),
        ],
      },
      reasons ? { tag: 'hr' } : null,
      reasons ? { tag: 'div', text: { tag: 'lark_md', content: truncate(reasons) } } : null,
      {
        tag: 'note',
        elements: [{
          tag: 'plain_text',
          content: `A股智能播报 · ${stock?.name || event.name} · 规则引擎判定，AI 不参与数值条件`,
        }],
      },
    ].filter(Boolean),
  };
}

export function buildReviewCard(review) {
  const ratio = Number(review.advanceRatio) || 0;
  const top = (review.stocks || [])
    .filter((stock) => stock.status === 'up')
    .slice(0, 5)
    .map((stock) => `• ${stock.name}（${stock.code}） ${fmtPct(stock.reviewChangePct)}`)
    .join('\n');
  return {
    config: { wide_screen_mode: true },
    header: {
      template: ratio >= 50 ? 'red' : 'blue',
      title: { tag: 'plain_text', content: `A股复盘 · ${review.targetDate} 上涨占比 ${ratio.toFixed(2)}%` },
    },
    elements: [
      {
        tag: 'div',
        fields: [
          field('播报股票', `${review.upCount} / ${review.totalStocks} 只上涨`),
          field('上涨占比', `${ratio.toFixed(2)}%`),
          field('下跌 / 平盘', `${review.downCount} / ${review.flatCount} 只`),
          field('缺行情', `${review.missingCount} 只`),
          field('平均涨幅', fmtPct(review.avgChangePct)),
          field('复盘时间', `${review.targetDate} · ${fmtTime(review.performedAt)}`),
        ],
      },
      top ? { tag: 'hr' } : null,
      top ? { tag: 'div', text: { tag: 'lark_md', content: `**上涨股票（前 5）**\n${truncate(top)}` } } : null,
      {
        tag: 'note',
        elements: [{
          tag: 'plain_text',
          content: `统计口径：上一交易日播报去重股票；${review.trigger === 'scheduled' ? `${review.slot || '09:16 / 10:30 / 14:15'} 自动复盘` : '手动复盘'}。`,
        }],
      },
    ].filter(Boolean),
  };
}

export function buildTestCard() {
  return {
    config: { wide_screen_mode: true },
    header: {
      template: 'blue',
      title: { tag: 'plain_text', content: 'A股智能播报 · 飞书连接测试' },
    },
    elements: [
      {
        tag: 'div',
        text: { tag: 'lark_md', content: '飞书 Webhook 已连通。之后触发播报和每天 09:16 / 10:30 / 14:15 复盘时，会向这里推送消息。' },
      },
      {
        tag: 'note',
        elements: [{ tag: 'plain_text', content: '如果不想接收，可在插件系统设置中关闭「飞书通知」。' }],
      },
    ],
  };
}

function withTimeout(promise, ms, label = '飞书请求') {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label}超时`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * Create the Feishu delivery service. `fetchImpl`, `loadConfig` etc. are
 * injectable for tests; production uses the profile-local 0600 config file.
 */
export function createFeishuService({
  getState,
  save = async () => {},
  now = () => new Date(),
  fetchImpl = globalThis.fetch,
  loadConfig = async () => ({
    webhook: String(env('FEISHU_WEBHOOK', '')).trim(),
    secret: String(env('FEISHU_SECRET', '')).trim(),
  }),
  saveConfig = async () => {
    throw new Error('云端飞书配置请在 Supabase Edge Secrets 设置 FEISHU_WEBHOOK / FEISHU_SECRET');
  },
  clearConfig = async () => {
    throw new Error('云端飞书配置请在 Supabase Edge Secrets 移除 FEISHU_WEBHOOK / FEISHU_SECRET');
  },
  queueDelayMs = 250,
  timeoutMs = 10_000,
} = {}) {
  let config = null;
  let loaded = false;
  let queue = Promise.resolve();
  let lastSentAt = null;
  let lastError = null;
  let lastType = null;

  async function init() {
    if (!loaded) {
      config = await loadConfig();
      loaded = true;
    }
    return config;
  }

  function settings() {
    return getState()?.settings || {};
  }

  function status() {
    const current = settings();
    return {
      configured: Boolean(config?.webhook),
      webhookMasked: maskWebhook(config?.webhook || ''),
      secretSet: Boolean(config?.secret),
      enabled: current.feishuEnabled !== false,
      notifyEvents: current.feishuNotifyEvents !== false,
      notifyReviews: current.feishuNotifyReviews !== false,
      lastSentAt,
      lastError,
      lastType,
    };
  }

  function enqueue(task) {
    const run = queue.then(async () => {
      if (queueDelayMs > 0) await sleep(queueDelayMs);
      return task();
    });
    queue = run.catch(() => {});
    return run;
  }

  async function post(card, type) {
    await init();
    if (!config?.webhook) throw new Error('尚未配置飞书 Webhook');
    const timestamp = String(Math.floor(now().getTime() / 1000));
    const payload = { msg_type: 'interactive', card };
    if (config.secret) {
      payload.timestamp = timestamp;
      payload.sign = await feishuSign(config.secret, timestamp);
    }
    const response = await withTimeout(fetchImpl(config.webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    }), timeoutMs);
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      // Non-JSON responses are treated as an HTTP-level failure below.
    }
    const code = Number(body?.code ?? body?.StatusCode ?? body?.status_code);
    if (!response.ok || (Number.isFinite(code) && code !== 0)) {
      throw new Error(`飞书返回错误：${body?.msg || body?.message || text.slice(0, 160) || `HTTP ${response.status}`}`);
    }
    lastSentAt = now().toISOString();
    lastError = null;
    lastType = type;
    console.info(`[ashare-broadcast] Feishu ${type} sent`);
    return { sent: true, at: lastSentAt, type };
  }

  async function sendEvent(event, stock) {
    if (!event || event.simulated) return { sent: false, reason: 'simulated' };
    const current = settings();
    if (current.feishuEnabled === false) return { sent: false, reason: 'disabled' };
    if (current.feishuNotifyEvents === false) return { sent: false, reason: 'events-disabled' };
    await init();
    if (!config?.webhook) return { sent: false, reason: 'not-configured' };
    return enqueue(() => post(buildEventCard(event, stock), 'event').catch((error) => {
      lastError = error.message;
      console.warn('[ashare-broadcast] Feishu event failed:', error.message);
      return { sent: false, reason: 'error', error: error.message };
    }));
  }

  async function sendReview(review) {
    if (!review) return { sent: false, reason: 'empty' };
    const current = settings();
    if (current.feishuEnabled === false) return { sent: false, reason: 'disabled' };
    if (current.feishuNotifyReviews === false) return { sent: false, reason: 'reviews-disabled' };
    await init();
    if (!config?.webhook) return { sent: false, reason: 'not-configured' };
    return enqueue(() => post(buildReviewCard(review), 'review').catch((error) => {
      lastError = error.message;
      console.warn('[ashare-broadcast] Feishu review failed:', error.message);
      return { sent: false, reason: 'error', error: error.message };
    }));
  }

  async function test() {
    await init();
    if (!config?.webhook) throw new Error('尚未配置飞书 Webhook，请先保存配置');
    try {
      return await enqueue(() => post(buildTestCard(), 'test'));
    } catch (error) {
      lastError = error.message;
      throw error;
    }
  }

  async function configure({ webhook, secret, clearSecret = false } = {}) {
    await init();
    const nextWebhook = String(webhook || '').trim() || config?.webhook || '';
    if (!nextWebhook) throw new Error('请填写飞书 Webhook');
    let parsed;
    try {
      parsed = new URL(nextWebhook);
    } catch {
      throw new Error('飞书 Webhook 格式无效');
    }
    if (parsed.protocol !== 'https:' || !/(^|\.)(feishu\.cn|larksuite\.com)$/i.test(parsed.hostname)) {
      throw new Error('飞书 Webhook 必须是 open.feishu.cn / open.larksuite.com 的 https 地址');
    }
    const nextSecret = clearSecret
      ? ''
      : (String(secret || '').trim() || config?.secret || '');
    await saveConfig({ webhook: nextWebhook, secret: nextSecret });
    config = { webhook: nextWebhook, secret: nextSecret, updatedAt: now().toISOString() };
    await save().catch(() => {});
    return status();
  }

  async function clear() {
    await clearConfig();
    config = null;
    lastError = null;
    lastSentAt = null;
    lastType = null;
    await save().catch(() => {});
    return status();
  }

  return { init, status, configure, clear, test, sendEvent, sendReview };
}
