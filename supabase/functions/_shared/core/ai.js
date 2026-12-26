/**
 * DeepSeek integration.
 *
 * DeepSeek is a narrator, never a judge: prompts contain the rule engine's
 * verdicts as immutable facts and explicitly forbid re-evaluating conditions.
 * Every failure degrades to a deterministic local summary, so an alert is still
 * delivered when the model or network is unavailable.
 */

import { env } from './env.js';
import { readApiKey } from './store.js';

const BASE_URL = () => (env('DEEPSEEK_BASE_URL', 'https://api.deepseek.com')).replace(/\/+$/, '');
const TIMEOUT_MS = 28_000;

export function maskKey(key) {
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

/** Resolve the key from the environment first, then the profile secret file. */
export async function resolveApiKey() {
  const envKey = (env('DEEPSEEK_API_KEY', '') || '').trim();
  if (envKey) return { key: envKey, source: 'env' };
  const stored = await readApiKey();
  return stored ? { key: stored, source: 'file' } : { key: null, source: null };
}

export async function aiStatus() {
  const { key, source } = await resolveApiKey();
  return {
    configured: Boolean(key),
    masked: key ? maskKey(key) : '',
    source,
    baseUrl: BASE_URL(),
    model: 'deepseek-chat',
  };
}

function localAnalysis({ event, stock, reason }) {
  const change = event.changePct;
  const direction = change >= 0 ? '上涨' : '下跌';
  const matched = (event.reasons || []).filter((item) => item.passed);
  const ruleNames = matched
    .filter((item) => item.source === 'monitor')
    .map((item) => item.label);
  const poolText = stock.origin === 'manual'
    ? '该股票由人工加入监控池，不依赖自动筛选条件'
    : `该股票满足股票池条件（市值 ${stock.fundamentals.marketCap} 亿元、股息率 ${stock.fundamentals.dividendYield}%）`;
  return {
    status: reason ? 'fallback' : 'ready',
    provider: 'local',
    model: 'local-template',
    summary: `${stock.name}（${stock.code}）当前${direction} ${Math.abs(change).toFixed(2)}%，触发「${event.ruleName}」。${poolText}。规则引擎已确认${ruleNames.length > 0 ? `「${ruleNames.join('、')}」` : '触发'}条件成立，以下解读仅基于已采集的行情与基本面数据。`,
    points: [
      `现价 ${event.price.toFixed(2)} 元，涨幅 ${change >= 0 ? '+' : ''}${change.toFixed(2)}%，量比 ${(event.snapshot?.volumeRatio || 0).toFixed(2)}。`,
      `总市值 ${stock.fundamentals.marketCap} 亿元，PE(TTM) ${stock.fundamentals.peTtm} 倍，PB ${stock.fundamentals.pb} 倍，ROE ${stock.fundamentals.roe}%。`,
      `近 1 个月涨停 ${stock.limitStats.m1.up} 次、跌停 ${stock.limitStats.m1.down} 次，所属行业为${stock.industry}。`,
    ],
    risk: '以上为程序化数据解读，不构成投资建议；请结合公司公告、行业景气与自身风险承受能力独立判断。',
    reason: reason || null,
    generatedAt: new Date().toISOString(),
    latencyMs: 0,
  };
}

function factsFor(event, stock, state) {
  const recent = (state.events || [])
    .filter((item) => item.code === stock.code && item.id !== event.id)
    .slice(0, 3)
    .map((item) => `${item.tradeDate} ${item.ruleName}（${item.levelLabel}）涨幅 ${item.changePct}%`);
  return {
    stock: {
      code: stock.code,
      name: stock.name,
      industry: stock.industry,
      board: stock.board,
      origin: stock.origin,
      tags: stock.tags,
      note: stock.note,
    },
    quote: stock.quote,
    fundamentals: stock.fundamentals,
    limitStats: stock.limitStats,
    event: {
      rule: event.ruleName,
      level: event.levelLabel,
      triggeredAt: event.triggeredAt,
      price: event.price,
      changePct: event.changePct,
      reasons: (event.reasons || []).map((item) => `${item.label}：${item.actualText}（${item.text}）`),
    },
    recentEvents: recent,
  };
}

function buildMessages(event, stock, state) {
  const facts = factsFor(event, stock, state);
  return [
    {
      role: 'system',
      content: [
        '你是一名严谨的 A 股行情解读助手。',
        '规则引擎已经完成全部数值判断，你必须把“事件与条件”视为既成事实，不得重新判断条件是否满足，不得修改价格、涨跌幅、市值、股息率等数字。',
        '你只负责：解释触发含义、结合基本面与近期交易特征做多维度说明、提示需要关注的风险。',
        '不得给出买入、卖出、加仓、减仓等交易建议，不得预测确定价格。',
        '输出严格 JSON，字段：summary（100-160 字中文）、points（3 条，每条不超过 60 字）、risk（一条风险提示，不超过 80 字）。',
      ].join('\n'),
    },
    {
      role: 'user',
      content: `请基于以下已由程序判定的数据生成播报解读：\n${JSON.stringify(facts, null, 2)}`,
    },
  ];
}

async function callDeepSeek(messages, settings, key, maxTokens = 800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE_URL()}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: settings.aiModel || 'deepseek-chat',
        messages,
        temperature: 0.35,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`DeepSeek HTTP ${response.status}: ${text.slice(0, 240)}`);
    }
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error('DeepSeek 返回了非 JSON 响应');
    }
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new Error('DeepSeek 返回内容为空');
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

function parseModelJson(content) {
  const trimmed = content.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('无法解析 DeepSeek JSON');
    parsed = JSON.parse(trimmed.slice(start, end + 1));
  }
  const summary = typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 400) : '';
  if (!summary) throw new Error('DeepSeek 未返回 summary');
  const points = Array.isArray(parsed.points)
    ? parsed.points.filter((item) => typeof item === 'string' && item.trim()).slice(0, 4).map((item) => item.trim().slice(0, 120))
    : [];
  const risk = typeof parsed.risk === 'string' ? parsed.risk.trim().slice(0, 200) : '';
  return { summary, points, risk };
}

/**
 * Analyze one trigger event. Always resolves; never throws into the monitor.
 */
export async function analyzeEvent({ event, stock, state, settings }) {
  const started = Date.now();
  const { key, source } = await resolveApiKey();
  if (!key) {
    return localAnalysis({ event, stock, reason: '未配置 DeepSeek API Key，已使用本地结构化摘要。' });
  }
  try {
    const content = await callDeepSeek(buildMessages(event, stock, state), settings, key);
    const parsed = parseModelJson(content);
    return {
      status: 'ready',
      provider: 'deepseek',
      model: settings.aiModel || 'deepseek-chat',
      summary: parsed.summary,
      points: parsed.points,
      risk: parsed.risk,
      reason: null,
      generatedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
      source,
    };
  } catch (error) {
    const message = error?.name === 'AbortError' ? 'DeepSeek 请求超时' : error?.message || 'DeepSeek 请求失败';
    console.warn('[ashare-broadcast] DeepSeek failed, using local fallback:', message);
    return localAnalysis({ event, stock, reason: `${message}；已使用本地结构化摘要，播报不受影响。` });
  }
}

/** On-demand fundamental summary for the drawer. */
export async function analyzeStock({ stock, state, settings, trigger }) {
  const started = Date.now();
  const { key } = await resolveApiKey();
  const event = trigger || {
    ruleName: '个股综合分析',
    levelLabel: '关注',
    triggeredAt: new Date().toISOString(),
    price: stock.quote.price,
    changePct: stock.quote.changePct,
    snapshot: stock.quote,
    reasons: [],
  };
  if (!key) {
    return localAnalysis({ event, stock, reason: '未配置 DeepSeek API Key，已使用本地结构化摘要。' });
  }
  try {
    const messages = buildMessages(event, stock, state);
    messages[1].content = `请基于以下程序化数据，生成一份个股基本面与今日盘面的综合摘要（不判断任何筛选条件）：\n${JSON.stringify(factsFor(event, stock, state), null, 2)}`;
    const content = await callDeepSeek(messages, settings, key, 900);
    const parsed = parseModelJson(content);
    return {
      status: 'ready',
      provider: 'deepseek',
      model: settings.aiModel || 'deepseek-chat',
      summary: parsed.summary,
      points: parsed.points,
      risk: parsed.risk,
      reason: null,
      generatedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
    };
  } catch (error) {
    const message = error?.name === 'AbortError' ? 'DeepSeek 请求超时' : error?.message || 'DeepSeek 请求失败';
    return localAnalysis({ event, stock, reason: `${message}；已使用本地结构化摘要。` });
  }
}

/** Connection test used by the settings page. */
export async function testConnection(settings = {}) {
  const { key } = await resolveApiKey();
  if (!key) return { ok: false, error: '尚未配置 API Key' };
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(`${BASE_URL()}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: settings.aiModel || 'deepseek-chat',
          messages: [{ role: 'user', content: '只回复两个字：正常' }],
          temperature: 0,
          max_tokens: 16,
        }),
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 160)}`);
      return { ok: true, latencyMs: Date.now() - started, model: settings.aiModel || 'deepseek-chat' };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    return {
      ok: false,
      error: error?.name === 'AbortError' ? '请求超时' : error?.message || '连接失败',
    };
  }
}
