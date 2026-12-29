/**
 * Data-provider adapter boundary.
 *
 * Business code only calls the four methods declared by `StockDataProvider`.
 * Swapping in a real vendor means implementing those methods and changing one
 * factory call; the rule engine, monitor, API, and UI stay untouched.
 */

import { env } from './env.js';
import {
  SESSION_LENGTH,
  dateKeyOf,
  formatHHMM,
  limitRatioFor,
  minuteOfDay,
  previousTradingDateKey,
  round2,
  tradingIndex,
} from './market.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** FNV-1a string hash, used to seed the deterministic mock generator. */
function hashString(input) {
  let hash = 2166136261 >>> 0;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Small, fast, deterministic PRNG. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable random stream per stock and trading date. */
function streamFor(code, dateKey, salt = '') {
  return mulberry32(hashString(`${code}|${dateKey}|${salt}`));
}

/**
 * Provider contract. Implementations may be async (HTTP vendors are), and the
 * monitor awaits every call.
 */
export class StockDataProvider {
  /** @returns {Promise<object>} normalized realtime quote */
  async get_realtime_quote(_code, _context) {
    throw new Error('StockDataProvider.get_realtime_quote() is not implemented');
  }

  /** @returns {Promise<object>} name, industry, board, fundamentals */
  async get_stock_basic(_code) {
    throw new Error('StockDataProvider.get_stock_basic() is not implemented');
  }

  /** @returns {Promise<Array<object>>} historical OHLC rows */
  async get_historical_quotes(_code, _range) {
    throw new Error('StockDataProvider.get_historical_quotes() is not implemented');
  }

  /** @returns {Promise<object>} limit-up/down counts for 5d/1m/3m/1y */
  async get_limit_statistics(_code) {
    throw new Error('StockDataProvider.get_limit_statistics() is not implemented');
  }

  /** Provider metadata rendered in the UI and returned by /health. */
  describe() {
    return {
      name: 'StockDataProvider',
      mode: 'unknown',
      delayed: false,
      capabilities: [],
      note: '',
    };
  }
}

/** Intraday minutes and the session index for one clock minute. */
function intradayLabel(index) {
  if (index <= 120) return formatHHMM(9 * 60 + 30 + index);
  return formatHHMM(13 * 60 + (index - 120));
}

/**
 * Deterministic mock provider.
 *
 * Prices are a smooth function of (code, trade date, session minute), so a
 * retry, a restart, or a duplicated scheduler pass yields the same quote and
 * the same rule verdict. That property is what makes the demo auditable.
 */
export class MockStockDataProvider extends StockDataProvider {
  constructor({ catalog = new Map() } = {}) {
    super();
    this.catalog = catalog;
  }

  describe() {
    return {
      name: 'MockStockDataProvider',
      mode: 'mock',
      delayed: false,
      capabilities: [
        'get_realtime_quote',
        'get_stock_basic',
        'get_historical_quotes',
        'get_limit_statistics',
      ],
      note: '内置确定性模拟行情，用于完整演示；替换 Provider 即可接入真实 A 股行情。',
    };
  }

  /** Deterministic quote for one stock at one session minute. */
  quoteFor(stock, { dateKey, minute, now = new Date() } = {}) {
    const rand = streamFor(stock.code, dateKey);
    const limitPct = limitRatioFor(stock.board, stock.name) * 100;
    const target = clamp(
      Number(stock.seedChange ?? stock.quote?.changePct ?? 0) + (rand() - 0.5) * 0.62,
      -limitPct * 0.82,
      limitPct * 0.82,
    );
    const t = tradingIndex(minute);
    const progress = t / SESSION_LENGTH;
    const phaseA = rand() * Math.PI * 2;
    const phaseB = rand() * Math.PI * 2;
    const wobbleAmp = 0.22 + rand() * 0.24;
    const gap = Number(stock.openGapPct ?? 0);

    const changeAt = (index) => {
      const p = index / SESSION_LENGTH;
      const wobble = wobbleAmp
        * (Math.sin(index / 7 + phaseA) - Math.sin(phaseA))
        * Math.sin(Math.PI * p);
      return target * Math.pow(p, 0.84) + wobble + gap * Math.exp(-index / 22);
    };

    let high = -Infinity;
    let low = Infinity;
    for (let index = 0; index <= t; index += 1) {
      const price = stock.prevClose * (1 + changeAt(index) / 100);
      if (price > high) high = price;
      if (price < low) low = price;
    }

    const changePct = changeAt(t);
    const price = round2(stock.prevClose * (1 + changePct / 100));
    const open = round2(stock.prevClose * (1 + gap / 100));
    const amountShape = Math.pow(progress, 0.88) * (0.92 + 0.12 * Math.sin(t / 17 + phaseB));
    const amount = round2(Math.max(0.01, Number(stock.baseAmount || 8) * amountShape));
    const turnoverRate = round2(
      Math.max(0.01, Number(stock.baseTurnover || 1) * Math.pow(progress, 0.9) * (0.9 + 0.2 * rand())),
    );
    const volumeRatio = round2(
      clamp(Number(stock.baseVolumeRatio || 1.2) * (0.82 + rand() * 0.38) * (0.9 + 0.25 * Math.sin(t / 11 + phaseA)), 0.2, 9),
    );

    return {
      price,
      prevClose: stock.prevClose,
      open,
      high: round2(Math.max(high, price, open)),
      low: round2(Math.min(low, price, open)),
      changePct: round2(changePct),
      amount,
      turnoverRate,
      volumeRatio,
      amplitude: round2(((Math.max(high, price) - Math.min(low, price)) / stock.prevClose) * 100),
      updatedAt: now.toISOString(),
      minute,
      tradeDate: dateKey,
      tradingIndex: t,
    };
  }

  /** Today's full intraday series up to the given minute. */
  intradayFor(stock, { dateKey, minute }) {
    const rand = streamFor(stock.code, dateKey, 'intraday');
    const limitPct = limitRatioFor(stock.board, stock.name) * 100;
    const target = clamp(Number(stock.seedChange ?? 0) + (rand() - 0.5) * 0.62, -limitPct * 0.82, limitPct * 0.82);
    const phaseA = rand() * Math.PI * 2;
    const gap = Number(stock.openGapPct ?? 0);
    const end = tradingIndex(minute);
    const volumeCurve = [];
    let volumeSum = 0;
    for (let index = 0; index <= end; index += 1) {
      const p = index / SESSION_LENGTH;
      const base = 0.55 + 0.9 * Math.pow(Math.abs(p - 0.5) * 2, 2.2);
      const noise = 0.75 + rand() * 0.5;
      volumeSum += base * noise;
      volumeCurve.push(base * noise);
    }

    const points = [];
    let cumulativePrice = 0;
    for (let index = 0; index <= end; index += 1) {
      const p = index / SESSION_LENGTH;
      const change = target * Math.pow(p, 0.84)
        + 0.22 * (Math.sin(index / 7 + phaseA) - Math.sin(phaseA)) * Math.sin(Math.PI * p)
        + gap * Math.exp(-index / 22);
      const price = round2(stock.prevClose * (1 + change / 100));
      cumulativePrice += price;
      points.push({
        index,
        time: intradayLabel(index),
        price,
        avg: round2(cumulativePrice / (index + 1)),
        volume: Math.round((volumeCurve[index] / Math.max(volumeSum, 1)) * 10_000) / 10_000,
      });
    }
    return points;
  }

  /** Value used for the compact table sparkline. */
  sparkFor(stock, { dateKey, minute, size = 40 }) {
    const points = this.intradayFor(stock, { dateKey, minute });
    if (points.length <= size) return points.map((point) => point.price);
    const step = (points.length - 1) / (size - 1);
    return Array.from({ length: size }, (_, index) => points[Math.round(index * step)].price);
  }

  async get_realtime_quote(code, context = {}) {
    const stock = context.stock;
    if (!stock) throw new Error(`unknown stock: ${code}`);
    const quote = this.quoteFor(stock, context);
    return quote;
  }

  async get_stock_basic(code) {
    const entry = this.catalog.get(code);
    return entry ? { ...entry } : null;
  }

  async get_historical_quotes(code, range = { days: 30 }) {
    const entry = this.catalog.get(code) || this.catalog.get(String(code));
    if (!entry) return [];
    const days = clamp(Number(range.days) || 30, 1, 250);
    const rand = streamFor(code, 'history', String(days));
    const rows = [];
    let close = Number(entry.prevClose || entry.price || 10);
    const today = new Date();
    for (let index = days - 1; index >= 0; index -= 1) {
      const date = new Date(today.getTime() - index * 86_400_000);
      const drift = (rand() - 0.47) * 0.018;
      const open = round2(close * (0.995 + rand() * 0.01));
      close = round2(close * (1 + drift));
      const high = round2(Math.max(open, close) * (1 + rand() * 0.008));
      const low = round2(Math.min(open, close) * (1 - rand() * 0.008));
      rows.push({
        date: date.toISOString().slice(0, 10),
        open,
        high,
        low,
        close,
        volume: Math.round(1_000_000 + rand() * 5_000_000),
      });
    }
    return rows;
  }

  async get_limit_statistics(code, context = {}) {
    const stock = context.stock;
    if (!stock) return null;
    return JSON.parse(JSON.stringify(stock.limitStats || {}));
  }

  /** Demo-only: force one stock into a designed trigger scenario. */
  applyScenario(stock, scenario, now = new Date()) {
    const price = round2(stock.prevClose * (1 + scenario.changePct / 100));
    const quote = {
      ...(stock.quote || {}),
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
      tradeDate: now ? new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10) : '',
      minute: 0,
      tradingIndex: 0,
      simulated: true,
    };
    return quote;
  }
}

const EASTMONEY_UA = 'Mozilla/5.0';
const EASTMONEY_QUOTE_BASE = () => env('EASTMONEY_QUOTE_BASE', 'https://push2.eastmoney.com');
const EASTMONEY_HISTORY_BASE = () => env('EASTMONEY_HISTORY_BASE', 'https://push2his.eastmoney.com');
const EASTMONEY_DATA_BASE = () => env('EASTMONEY_DATA_BASE', 'https://datacenter-web.eastmoney.com');
const TENCENT_QUOTE_BASE = () => env('TENCENT_QUOTE_BASE', 'https://qt.gtimg.cn');
const EASTMONEY_QUOTE_FIELDS = [
  'f43', 'f44', 'f45', 'f46', 'f47', 'f48', 'f50', 'f57', 'f58', 'f59', 'f60',
  'f116', 'f117', 'f127', 'f162', 'f164', 'f167', 'f168', 'f169', 'f170', 'f171', 'f173',
].join(',');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function withTimeout(promise, ms, label = 'request') {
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

function finiteNumber(value) {
  if (value == null || value === '' || value === '-') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeNumber(value, fallback = 0) {
  const number = finiteNumber(value);
  return number == null ? fallback : number;
}

function eastmoneyMarket(code) {
  // Shanghai 6/9; Shenzhen 0/2/3; Beijing 4/8/92 is served on market 0.
  return /^(6|9)/.test(code) ? 1 : 0;
}

function eastmoneySecid(code) {
  return `${eastmoneyMarket(code)}.${code}`;
}

function tencentSymbol(code) {
  if (/^(6|9)/.test(code)) return `sh${code}`;
  if (/^(4|8|92)/.test(code)) return `bj${code}`;
  return `sz${code}`;
}

function boardForCode(code) {
  if (/^(688|689)/.test(code)) return 'star';
  if (/^(300|301)/.test(code)) return 'chinext';
  if (/^(4|8|92)/.test(code)) return 'bse';
  return 'main';
}

/**
 * Eastmoney public quote adapter.
 *
 * Endpoint notes:
 * - push2 quote: real-time snapshot; no authentication, but subject to rate
 *   limits and vendor terms. This is not an official licensed market-data API.
 * - push2his kline: daily bars used to derive limit-up/down counts.
 * - datacenter-web: dividend history used to derive a trailing dividend yield.
 *
 * All numeric fields are normalized into the same contract as the mock
 * provider, so the rule engine does not know which vendor produced them.
 */
export class EastmoneyStockDataProvider extends StockDataProvider {
  constructor({
    catalog = new Map(),
    fetchImpl,
    timeoutMs = 9000,
    quoteBase,
    historyBase,
    dataBase,
  } = {}) {
    super();
    this.catalog = catalog;
    const impl = fetchImpl || ((...args) => globalThis.fetch(...args));
    this.fetchImpl = (...args) => impl(...args);
    this.timeoutMs = clamp(Number(timeoutMs) || 9000, 2000, 30_000);
    this.quoteBase = quoteBase || EASTMONEY_QUOTE_BASE();
    this.historyBase = historyBase || EASTMONEY_HISTORY_BASE();
    this.dataBase = dataBase || EASTMONEY_DATA_BASE();
    this.dividendCache = new Map();
    this.limitCache = new Map();
    this.intradayCache = new Map();
    this.inflight = new Map();
    this.marketCache = { at: 0, value: null };
    this.marketDividendCache = { at: 0, value: null };
    this.marketFailureAt = 0;
    this.failureCount = 0;
    this.blockedUntil = 0;
  }

  describe() {
    return {
      name: 'EastmoneyStockDataProvider',
      label: '东方财富（公开行情接口）',
      mode: 'live',
      delayed: false,
      batchQuoteSource: 'tencent',
      capabilities: [
        'get_realtime_quote',
        'get_stock_basic',
        'get_historical_quotes',
        'get_limit_statistics',
        'get_market_snapshot',
        'get_realtime_quotes',
        'intraday',
      ],
      note: '东方财富公开行情接口，适合个人研究；监控批量行情优先腾讯免费行情，失败时回退东方财富。生产/商业使用请改用授权数据源。行情可能延迟、限流或随供应商调整。',
      terms: '非官方授权 API，请遵守数据供应商服务条款并控制请求频率。',
    };
  }

  async fetchJson(url, referer) {
    if (Date.now() < this.blockedUntil) {
      throw new Error('东方财富接口暂时限流，已暂停请求');
    }
    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await withTimeout(
          this.fetchImpl(url, {
            method: 'GET',
            headers: {
              'user-agent': EASTMONEY_UA,
              referer: referer || 'https://quote.eastmoney.com/',
            },
          }),
          this.timeoutMs,
          '东方财富请求',
        );
        const text = await response.text();
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 120)}`);
        try {
          const payload = JSON.parse(text);
          this.failureCount = 0;
          return payload;
        } catch {
          throw new Error('东方财富返回了非 JSON 响应');
        }
      } catch (error) {
        lastError = error;
        if (attempt < 2) await sleep(320 * (attempt + 1));
      }
    }
    this.failureCount += 1;
    if (this.failureCount >= 3) {
      this.failureCount = 0;
      this.blockedUntil = Date.now() + 30_000;
      console.warn('[ashare-broadcast] Eastmoney circuit opened for 30s');
    }
    throw lastError || new Error('东方财富请求失败');
  }

  async fetchQuoteRaw(code) {
    const clean = String(code || '').trim();
    if (!/^\d{6}$/.test(clean)) throw new Error(`股票代码无效：${code}`);
    const url = `${this.quoteBase}/api/qt/stock/get?secid=${eastmoneySecid(clean)}&fields=${EASTMONEY_QUOTE_FIELDS}`;
    const payload = await this.fetchJson(url, 'https://quote.eastmoney.com/');
    if (!payload || payload.rc !== 0 || !payload.data) {
      throw new Error(`东方财富未找到 ${clean} 的行情`);
    }
    return payload.data;
  }

  parseQuote(data, code, context = {}, stock = {}) {
    const now = context.now || new Date();
    const decimals = finiteNumber(data.f59);
    const scale = 10 ** (decimals != null && decimals >= 0 && decimals <= 6 ? decimals : 2);
    const priceRaw = finiteNumber(data.f43);
    const prevClose = round2(safeNumber(data.f60) / scale);
    const price = priceRaw != null && priceRaw > 0 ? round2(priceRaw / scale) : prevClose;
    const suspended = !(priceRaw != null && priceRaw > 0);
    const open = round2(safeNumber(data.f46, price * scale) / scale);
    const high = round2(safeNumber(data.f44, price * scale) / scale);
    const low = round2(safeNumber(data.f45, price * scale) / scale);
    const changePct = finiteNumber(data.f170) != null
      ? safeNumber(data.f170) / 100
      : (prevClose > 0 ? ((price / prevClose) - 1) * 100 : 0);
    const peTtm = finiteNumber(data.f164) != null ? safeNumber(data.f164) / 100 : safeNumber(data.f162) / 100;
    const industry = typeof data.f127 === 'string' && data.f127 !== '-' ? data.f127 : (stock.industry || '');
    return {
      code: String(data.f57 || code),
      name: String(data.f58 || stock.name || code),
      price,
      prevClose,
      open,
      high,
      low,
      changePct: round2(changePct),
      amount: round2(safeNumber(data.f48) / 1e8),
      turnoverRate: round2(safeNumber(data.f168) / 100),
      volumeRatio: round2(safeNumber(data.f50) / 100),
      amplitude: round2(safeNumber(data.f171) / 100),
      volume: safeNumber(data.f47),
      updatedAt: now.toISOString(),
      minute: context.minute ?? minuteOfDay(now),
      tradeDate: context.dateKey || dateKeyOf(now),
      tradingIndex: tradingIndex(context.minute ?? minuteOfDay(now)),
      suspended,
      industry,
      fundamentals: {
        marketCap: round2(safeNumber(data.f116) / 1e8),
        floatMarketCap: round2(safeNumber(data.f117) / 1e8),
        peTtm: round2(peTtm),
        pb: round2(safeNumber(data.f167) / 100),
        roe: round2(safeNumber(data.f173)),
        dividendYield: round2(safeNumber(stock.fundamentals?.dividendYield)),
        industry,
        reportDate: stock.fundamentals?.reportDate || '',
      },
    };
  }

  async getDividendPerShare(code) {
    const cached = this.dividendCache.get(code);
    if (cached && Date.now() - cached.at < 12 * 60 * 60 * 1000) return cached.value;
    const key = `dividend:${code}`;
    if (this.inflight.has(key)) return this.inflight.get(key);
    const task = (async () => {
      try {
        const filter = encodeURIComponent(`(SECURITY_CODE="${code}")`);
        const url = `${this.dataBase}/api/data/v1/get?reportName=RPT_SHAREBONUS_DET&columns=ALL&filter=${filter}&pageNumber=1&pageSize=20&sortTypes=-1&sortColumns=EX_DIVIDEND_DATE`;
        const payload = await this.fetchJson(url, 'https://data.eastmoney.com/');
        const rows = payload?.result?.data || [];
        if (!Array.isArray(rows) || rows.length === 0) {
          this.dividendCache.set(code, { at: Date.now(), value: 0 });
          return 0;
        }
        const cutoff = Date.now() - 365 * 86_400_000;
        let trailing = 0;
        let latest = 0;
        for (const row of rows) {
          if (row.ASSIGN_PROGRESS && !String(row.ASSIGN_PROGRESS).includes('实施')) continue;
          const perShare = safeNumber(row.PRETAX_BONUS_RMB) / 10;
          if (!(perShare > 0)) continue;
          if (latest === 0) latest = perShare;
          const rawDate = String(row.EX_DIVIDEND_DATE || '').replace(' ', 'T');
          const exDate = rawDate ? Date.parse(`${rawDate}+08:00`) : NaN;
          if (Number.isFinite(exDate) && exDate >= cutoff) trailing += perShare;
        }
        const value = trailing > 0 ? trailing : latest;
        this.dividendCache.set(code, { at: Date.now(), value });
        return value;
      } catch (error) {
        console.warn('[ashare-broadcast] Eastmoney dividend failed:', code, error && error.message);
        return null;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, task);
    return task;
  }

  async fetchKlines(code, limit = 260) {
    const lmt = clamp(Number(limit) || 260, 1, 500);
    const url = `${this.historyBase}/api/qt/stock/kline/get?secid=${eastmoneySecid(code)}&klt=101&fqt=1&lmt=${lmt}&end=20500101&fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61`;
    const payload = await this.fetchJson(url, 'https://quote.eastmoney.com/');
    const lines = payload?.data?.klines;
    if (!Array.isArray(lines)) return [];
    return lines.map((line) => {
      const fields = String(line).split(',');
      return {
        date: fields[0],
        open: safeNumber(fields[1]),
        close: safeNumber(fields[2]),
        high: safeNumber(fields[3]),
        low: safeNumber(fields[4]),
        volume: safeNumber(fields[5]),
        amount: safeNumber(fields[6]),
        amplitude: safeNumber(fields[7]),
        pct: safeNumber(fields[8]),
        change: safeNumber(fields[9]),
        turnover: safeNumber(fields[10]),
      };
    });
  }

  async getLimitStatistics(code, context = {}) {
    const stock = context.stock || { board: boardForCode(code), name: '' };
    const cached = this.limitCache.get(code);
    if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.value;
    const key = `limit:${code}`;
    if (this.inflight.has(key)) return this.inflight.get(key);
    const task = (async () => {
      try {
        const rows = await this.fetchKlines(code, 260);
        if (rows.length === 0) return null;
        const ratio = limitRatioFor(stock.board || boardForCode(code), stock.name || '') * 100;
        const threshold = Math.max(0.5, ratio - 0.2);
        const count = (windowSize) => {
          const recent = rows.slice(-windowSize);
          return {
            up: recent.filter((row) => row.pct >= threshold).length,
            down: recent.filter((row) => row.pct <= -threshold).length,
          };
        };
        const value = { d5: count(5), m1: count(22), m3: count(66), y1: count(250) };
        this.limitCache.set(code, { at: Date.now(), value });
        return value;
      } catch (error) {
        console.warn('[ashare-broadcast] Eastmoney limit stats failed:', code, error && error.message);
        return null;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, task);
    return task;
  }

  async get_limit_statistics(code, context = {}) {
    return this.getLimitStatistics(code, context);
  }

  async get_realtime_quote(code, context = {}) {
    const data = await this.fetchQuoteRaw(code);
    const stock = context.stock || {
      code,
      name: String(data.f58 || code),
      board: boardForCode(code),
      fundamentals: {},
      quote: {},
    };
    const quote = this.parseQuote(data, code, context, stock);
    // A quote poll must stay cheap: dividend/limit history is fetched by
    // get_stock_basic / get_limit_statistics, not on every minute tick.
    quote.fundamentals.dividendYield = round2(safeNumber(stock.fundamentals?.dividendYield));
    return quote;
  }

  async fetchTencentQuotes(list) {
    const chunks = [];
    for (let index = 0; index < list.length; index += 50) chunks.push(list.slice(index, index + 50));
    let lastError = null;
    const pages = await mapLimit(chunks, 2, async (chunk) => {
      try {
        const symbols = chunk.map(tencentSymbol).join(',');
        const response = await withTimeout(
          this.fetchImpl(`${TENCENT_QUOTE_BASE()}/q=${symbols}`, {
            method: 'GET',
            headers: {
              'user-agent': EASTMONEY_UA,
              referer: 'https://gu.qq.com/',
            },
          }),
          this.timeoutMs,
          '腾讯行情请求',
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const buffer = typeof response.arrayBuffer === 'function' ? await response.arrayBuffer() : null;
        const text = buffer
          ? new TextDecoder('gbk').decode(buffer)
          : await response.text();
        return text.split(/\r?\n/);
      } catch (error) {
        lastError = error;
        console.warn('[ashare-cloud] Tencent batch quote failed:', error && error.message);
        return [];
      }
    });
    const lines = pages.flat();
    if (lines.length === 0 && lastError) throw lastError;
    const result = new Map();
    for (const line of lines) {
      const match = line.match(/^v_(?:sh|sz|bj)(\d{6})="(.*)";?\s*$/);
      if (!match) continue;
      const fields = match[2].split('~');
      if (fields.length < 50) continue;
      const code = String(fields[2] || match[1]);
      if (!/^\d{6}$/.test(code)) continue;
      const price = safeNumber(fields[3]);
      if (!(price > 0)) continue;
      const prevClose = safeNumber(fields[4]);
      const changePct = safeNumber(fields[32]);
      const fundamentals = {};
      const totalCap = round2(safeNumber(fields[45]));
      const floatCap = round2(safeNumber(fields[44]));
      const peTtm = finiteNumber(fields[39]);
      const pb = finiteNumber(fields[46]);
      if (totalCap > 0) fundamentals.marketCap = totalCap;
      if (floatCap > 0) fundamentals.floatMarketCap = floatCap;
      if (peTtm != null) fundamentals.peTtm = round2(peTtm);
      if (pb != null) fundamentals.pb = round2(pb);
      const quote = {
        code,
        name: String(fields[1] || code),
        price: round2(price),
        changePct: round2(changePct),
        prevClose: prevClose > 0 ? round2(prevClose) : round2(price / (1 + changePct / 100)),
        open: round2(safeNumber(fields[5])),
        high: round2(safeNumber(fields[33])),
        low: round2(safeNumber(fields[34])),
        amount: round2(safeNumber(fields[37]) / 10000),
        turnoverRate: round2(safeNumber(fields[38])),
        volumeRatio: round2(safeNumber(fields[49])),
        amplitude: round2(safeNumber(fields[43])),
        updatedAt: new Date().toISOString(),
      };
      if (Object.keys(fundamentals).length > 0) quote.fundamentals = fundamentals;
      result.set(code, quote);
    }
    return result;
  }

  async fetchEastmoneyQuotes(list) {
    const chunks = [];
    for (let index = 0; index < list.length; index += 50) chunks.push(list.slice(index, index + 50));
    let lastError = null;
    const pages = await mapLimit(chunks, 2, async (chunk) => {
      const secids = chunk.map((code) => eastmoneySecid(code)).join(',');
      const url = `${this.quoteBase}/api/qt/ulist.np/get?fltt=2&invt=2&secids=${secids}&fields=f2,f3,f6,f7,f8,f9,f10,f12,f14,f15,f16,f17,f18,f20,f21,f23,f100`;
      try {
        const payload = await this.fetchJson(url, 'https://quote.eastmoney.com/');
        return Array.isArray(payload?.data?.diff) ? payload.data.diff : [];
      } catch (error) {
        lastError = error;
        console.warn('[ashare-cloud] Eastmoney batch quote failed:', error && error.message);
        return [];
      }
    });
    const rows = pages.flat();
    if (rows.length === 0 && lastError) throw lastError;
    const result = new Map();
    for (const row of rows) {
      const price = safeNumber(row.f2);
      const changePct = safeNumber(row.f3);
      const prevClose = safeNumber(row.f18);
      if (!(price > 0)) continue;
      const code = String(row.f12);
      const fundamentals = {};
      const marketCap = round2(safeNumber(row.f20) / 1e8);
      const floatMarketCap = round2(safeNumber(row.f21) / 1e8);
      const peTtm = finiteNumber(row.f9);
      const pb = finiteNumber(row.f23);
      if (marketCap > 0) fundamentals.marketCap = marketCap;
      if (floatMarketCap > 0) fundamentals.floatMarketCap = floatMarketCap;
      if (peTtm != null) fundamentals.peTtm = round2(peTtm);
      if (pb != null) fundamentals.pb = round2(pb);
      const industry = String(row.f100 || '').trim();
      const quote = {
        code,
        name: String(row.f14 || code),
        price: round2(price),
        changePct: round2(changePct),
        prevClose: prevClose > 0 ? round2(prevClose) : round2(price / (1 + changePct / 100)),
        open: round2(safeNumber(row.f17)),
        high: round2(safeNumber(row.f15)),
        low: round2(safeNumber(row.f16)),
        amount: round2(safeNumber(row.f6) / 1e8),
        turnoverRate: round2(safeNumber(row.f8)),
        volumeRatio: round2(safeNumber(row.f10)),
        amplitude: round2(safeNumber(row.f7)),
        updatedAt: new Date().toISOString(),
      };
      if (industry) {
        quote.industry = industry;
        fundamentals.industry = industry;
      }
      if (Object.keys(fundamentals).length > 0) quote.fundamentals = fundamentals;
      result.set(code, quote);
    }
    return result;
  }

  /**
   * Batch quotes for monitoring and review.
   * Tencent is primary because Eastmoney's public push2 hosts throttle the
   * shared Supabase egress IP during the last part of the session; Eastmoney
   * remains the fallback and the source for single-stock/detail/valuation APIs.
   */
  async get_realtime_quotes(codes = []) {
    const list = [...new Set((Array.isArray(codes) ? codes : []).map(String).filter((code) => /^\d{6}$/.test(code)))];
    if (list.length === 0) return new Map();
    let result = new Map();
    let lastError = null;
    try {
      result = await this.fetchTencentQuotes(list);
    } catch (error) {
      lastError = error;
      console.warn('[ashare-cloud] Tencent batch primary failed:', error && error.message);
    }
    const missing = list.filter((code) => !result.has(code));
    if (missing.length > 0) {
      try {
        const fallback = await this.fetchEastmoneyQuotes(missing);
        for (const [code, quote] of fallback) result.set(code, quote);
      } catch (error) {
        lastError = error;
        console.warn('[ashare-cloud] Eastmoney batch fallback failed:', error && error.message);
      }
    }
    if (result.size === 0 && lastError) throw lastError;
    return result;
  }

  async get_stock_basic(code) {
    const clean = String(code || '').trim();
    const data = await this.fetchQuoteRaw(clean);
    const now = new Date();
    const stock = {
      code: clean,
      name: String(data.f58 || clean),
      board: boardForCode(clean),
      fundamentals: { industry: data.f127 || '' },
      quote: {},
    };
    const quote = this.parseQuote(data, clean, { dateKey: dateKeyOf(now), minute: minuteOfDay(now), now }, stock);
    const dividendPerShare = await this.getDividendPerShare(clean);
    const dividendYield = dividendPerShare != null && quote.price > 0
      ? round2((dividendPerShare / quote.price) * 100)
      : 0;
    const floatRatio = quote.fundamentals.marketCap > 0
      ? round2((quote.fundamentals.floatMarketCap / quote.fundamentals.marketCap) * 100) / 100
      : 0.75;
    return {
      code: clean,
      name: quote.name,
      industry: quote.industry || '—',
      board: boardForCode(clean),
      price: quote.price,
      changePct: quote.changePct,
      prevClose: quote.prevClose,
      openGap: quote.prevClose > 0 ? round2(((quote.open / quote.prevClose) - 1) * 100) : 0,
      marketCap: quote.fundamentals.marketCap,
      floatRatio,
      dividendYield,
      peTtm: quote.fundamentals.peTtm,
      pb: quote.fundamentals.pb,
      roe: quote.fundamentals.roe,
      amount: quote.amount,
      turnover: quote.turnoverRate,
      volumeRatio: quote.volumeRatio,
      note: '从东方财富实时行情添加；行情与财务字段会自动刷新。',
    };
  }

  async fetchValuationPage(date, page) {
    const filter = encodeURIComponent(`(TRADE_DATE='${date}')`);
    const url = `${this.dataBase}/api/data/v1/get?reportName=RPT_VALUEANALYSIS_DET&columns=SECURITY_CODE,SECURITY_NAME_ABBR,BOARD_NAME,CLOSE_PRICE,CHANGE_RATE,TOTAL_MARKET_CAP,NOTLIMITED_MARKETCAP_A,PE_TTM,PB_MRQ,TRADE_DATE&pageNumber=${page}&pageSize=500&sortTypes=-1&sortColumns=TOTAL_MARKET_CAP&filter=${filter}`;
    const payload = await this.fetchJson(url, 'https://data.eastmoney.com/');
    if (!payload?.success || !payload?.result) throw new Error(payload?.message || '估值数据为空');
    return {
      total: safeNumber(payload.result.count),
      pages: Math.max(1, Number(payload.result.pages) || 1),
      rows: Array.isArray(payload.result.data) ? payload.result.data : [],
    };
  }

  async getMarketDividendPerShare() {
    const cached = this.marketDividendCache;
    const ttl = cached.failed ? 5 * 60 * 1000 : 12 * 60 * 60 * 1000;
    if (cached.value && Date.now() - cached.at < ttl) return cached.value;
    try {
      const today = dateKeyOf(new Date());
      const cutoff = dateKeyOf(new Date(Date.now() - 365 * 86_400_000));
      const filter = encodeURIComponent(`(EX_DIVIDEND_DATE>='${cutoff}')(EX_DIVIDEND_DATE<='${today}')`);
      const base = `${this.dataBase}/api/data/v1/get?reportName=RPT_SHAREBONUS_DET&columns=SECURITY_CODE,PRETAX_BONUS_RMB,EX_DIVIDEND_DATE,ASSIGN_PROGRESS&pageSize=500&sortTypes=-1&sortColumns=EX_DIVIDEND_DATE&filter=${filter}`;
      const first = await this.fetchJson(`${base}&pageNumber=1`, 'https://data.eastmoney.com/');
      const pages = Math.max(1, Number(first?.result?.pages) || 1);
      const rest = await mapLimit(
        Array.from({ length: Math.max(0, pages - 1) }, (_, index) => index + 2),
        3,
        async (page) => {
          try {
            await sleep(50);
            const payload = await this.fetchJson(`${base}&pageNumber=${page}`, 'https://data.eastmoney.com/');
            return payload?.result?.data || [];
          } catch (error) {
            console.warn('[ashare-broadcast] Eastmoney market dividend page failed:', page, error && error.message);
            return [];
          }
        },
      );
      const rows = [first?.result?.data || [], ...rest].flat();
      const trailing = new Map();
      const latest = new Map();
      for (const row of rows) {
        const code = String(row.SECURITY_CODE || '').trim();
        if (!/^\d{6}$/.test(code)) continue;
        if (row.ASSIGN_PROGRESS && !String(row.ASSIGN_PROGRESS).includes('实施')) continue;
        const perShare = safeNumber(row.PRETAX_BONUS_RMB) / 10;
        if (!(perShare > 0)) continue;
        if (!latest.has(code)) latest.set(code, perShare);
        const exDate = Date.parse(String(row.EX_DIVIDEND_DATE || '').replace(' ', 'T') + '+08:00');
        if (Number.isFinite(exDate) && exDate >= Date.now() - 365 * 86_400_000) {
          trailing.set(code, (trailing.get(code) || 0) + perShare);
        }
      }
      const result = new Map();
      for (const code of new Set([...latest.keys(), ...trailing.keys()])) {
        result.set(code, trailing.get(code) || latest.get(code) || 0);
      }
      this.marketDividendCache = { at: Date.now(), value: result, failed: result.size === 0 };
      return result;
    } catch (error) {
      console.warn('[ashare-broadcast] Eastmoney market dividend scan failed:', error && error.message);
      this.marketDividendCache = { at: Date.now(), value: new Map(), failed: true };
      return this.marketDividendCache.value;
    }
  }

  /** Full A-share snapshot for pool discovery; cached for 10 minutes. */
  async get_market_snapshot() {
    if (this.marketCache.value && Date.now() - this.marketCache.at < 10 * 60 * 1000) {
      return this.marketCache.value;
    }
    if (this.marketFailureAt && Date.now() - this.marketFailureAt < 60_000) {
      throw new Error('东方财富全市场接口暂时限流，请 1 分钟后重试');
    }
    const now = new Date();
    const dates = [...new Set([dateKeyOf(now), previousTradingDateKey(now)])];
    let selected = null;
    for (const date of dates) {
      try {
        const first = await this.fetchValuationPage(date, 1);
        if (first.rows.length === 0) continue;
        selected = { date, first };
        break;
      } catch (error) {
        console.warn('[ashare-broadcast] Eastmoney valuation date failed:', date, error && error.message);
      }
    }
    if (!selected) {
      this.marketFailureAt = Date.now();
      throw new Error('东方财富估值数据不可用（非交易时段或接口限流）');
    }
    const { date, first } = selected;
    const failedPages = [];
    const rest = await mapLimit(
      Array.from({ length: Math.max(0, first.pages - 1) }, (_, index) => index + 2),
      3,
      async (page) => {
        try {
          await sleep(50);
          return (await this.fetchValuationPage(date, page)).rows;
        } catch (error) {
          failedPages.push(page);
          console.warn('[ashare-broadcast] Eastmoney valuation page failed:', page, error && error.message);
          return [];
        }
      },
    );
    const rows = [first.rows, ...rest].flat();
    const unique = new Map();
    for (const row of rows) {
      const code = String(row.SECURITY_CODE || '').trim();
      if (/^\d{6}$/.test(code) && !unique.has(code)) unique.set(code, row);
    }
    const dpsMap = await this.getMarketDividendPerShare();
    const stocks = [];
    for (const row of unique.values()) {
      const price = safeNumber(row.CLOSE_PRICE);
      const changePct = safeNumber(row.CHANGE_RATE);
      const marketCap = round2(safeNumber(row.TOTAL_MARKET_CAP) / 1e8);
      if (!(price > 0) || !(marketCap > 0)) continue;
      const floatMarketCap = round2(safeNumber(row.NOTLIMITED_MARKETCAP_A) / 1e8);
      const peTtm = round2(safeNumber(row.PE_TTM));
      const pb = round2(safeNumber(row.PB_MRQ));
      const dividendPerShare = dpsMap.get(String(row.SECURITY_CODE)) || 0;
      stocks.push({
        code: String(row.SECURITY_CODE),
        name: String(row.SECURITY_NAME_ABBR || row.SECURITY_CODE),
        industry: String(row.BOARD_NAME || '—'),
        board: boardForCode(String(row.SECURITY_CODE)),
        price: round2(price),
        changePct: round2(changePct),
        prevClose: changePct > -100 ? round2(price / (1 + changePct / 100)) : price,
        marketCap,
        floatMarketCap,
        floatRatio: marketCap > 0 ? round2((floatMarketCap / marketCap) * 100) / 100 : 0.75,
        dividendYield: price > 0 ? round2((dividendPerShare / price) * 100) : 0,
        peTtm,
        pb,
        roe: peTtm > 0 && pb > 0 ? round2((pb / peTtm) * 100) : 0,
        amount: 0,
        turnover: 0,
        volumeRatio: 0,
        amplitude: 0,
        openGap: 0,
        note: '全市场筛选自动入池，行情与财务字段会随监控刷新。',
      });
    }
    const result = {
      stocks,
      total: first.total,
      pages: first.pages,
      failedPages: failedPages.length,
      missingPages: failedPages.slice(0, 10),
      tradeDate: date,
      source: 'eastmoney-valuation',
      dividendDataAvailable: dpsMap.size > 0,
      missingFields: ['amount', 'turnover_rate', 'volume_ratio', 'amplitude', 'limit_up_1m', 'limit_down_1m', 'consecutive_up_days', 'new_high_days'],
      fetchedAt: new Date().toISOString(),
    };
    if (failedPages.length === 0) this.marketCache = { at: Date.now(), value: result };
    else this.marketFailureAt = Date.now();
    return result;
  }

  async get_historical_quotes(code, range = { days: 30 }) {
    const days = clamp(Number(range?.days) || 30, 1, 500);
    const rows = await this.fetchKlines(code, days);
    return rows.map((row) => ({
      date: row.date,
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      volume: row.volume,
    }));
  }

  async intradayFor(stock, { dateKey, now = new Date() } = {}) {
    const key = `${stock.code}:${dateKey || dateKeyOf(now)}`;
    const cached = this.intradayCache.get(key);
    if (cached && Date.now() - cached.at < 20_000) return cached.value;
    try {
      const url = `${this.historyBase}/api/qt/stock/trends2/get?secid=${eastmoneySecid(stock.code)}&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1&iscr=0`;
      const payload = await this.fetchJson(url, 'https://quote.eastmoney.com/');
      const trends = payload?.data?.trends;
      if (!Array.isArray(trends)) return [];
      const points = trends.map((line, index) => {
        const fields = String(line).split(',');
        return {
          index,
          time: String(fields[0] || '').slice(11, 16),
          price: safeNumber(fields[2]),
          avg: safeNumber(fields[7]),
          volume: safeNumber(fields[5]),
        };
      }).filter((point) => point.time && point.price > 0);
      this.intradayCache.set(key, { at: Date.now(), value: points });
      return points;
    } catch (error) {
      console.warn('[ashare-broadcast] Eastmoney intraday failed:', stock.code, error && error.message);
      return [];
    }
  }
}

/** Factory used by the Host entry point. */
export function createProvider(options = {}) {
  const name = options.name || 'mock';
  if (name === 'mock') return new MockStockDataProvider({ catalog: options.catalog });
  if (name === 'eastmoney') {
    return new EastmoneyStockDataProvider({
      catalog: options.catalog,
      fetchImpl: options.fetchImpl,
      timeoutMs: options.timeoutMs,
      quoteBase: options.quoteBase,
      historyBase: options.historyBase,
      dataBase: options.dataBase,
    });
  }
  throw new Error(`unknown data provider: ${name}`);
}
