/**
 * Deterministic rule engine.
 *
 * The engine owns every numeric decision. DeepSeek never evaluates a
 * condition; it only receives the engine's verdict and explains it. All
 * evaluation functions are pure and return the actual value they compared,
 * which makes a trigger auditable after the fact.
 */

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** Supported fields. Adding a field here makes it available to both rules and the UI. */
export const RULE_FIELDS = {
  market_cap: {
    label: '市值', unit: '亿元', group: 'fundamental', digits: 0,
    get: (s) => s.fundamentals?.marketCap,
  },
  float_market_cap: {
    label: '流通市值', unit: '亿元', group: 'fundamental', digits: 0,
    get: (s) => s.fundamentals?.floatMarketCap,
  },
  dividend_yield: {
    label: '股息率', unit: '%', group: 'fundamental', digits: 2,
    get: (s) => s.fundamentals?.dividendYield,
  },
  pe_ttm: {
    label: 'PE(TTM)', unit: '倍', group: 'fundamental', digits: 1,
    get: (s) => s.fundamentals?.peTtm,
  },
  pb: {
    label: 'PB', unit: '倍', group: 'fundamental', digits: 2,
    get: (s) => s.fundamentals?.pb,
  },
  roe: {
    label: 'ROE', unit: '%', group: 'fundamental', digits: 2,
    get: (s) => s.fundamentals?.roe,
  },
  price: {
    label: '现价', unit: '元', group: 'quote', digits: 2,
    get: (s) => s.quote?.price,
  },
  change_pct: {
    label: '涨幅', unit: '%', group: 'quote', digits: 2,
    get: (s) => s.quote?.changePct,
  },
  turnover_rate: {
    label: '换手率', unit: '%', group: 'quote', digits: 2,
    get: (s) => s.quote?.turnoverRate,
  },
  amount: {
    label: '成交额', unit: '亿元', group: 'quote', digits: 2,
    get: (s) => s.quote?.amount,
  },
  volume_ratio: {
    label: '量比', unit: '倍', group: 'quote', digits: 2,
    get: (s) => s.quote?.volumeRatio,
  },
  amplitude: {
    label: '振幅', unit: '%', group: 'quote', digits: 2,
    get: (s) => s.quote?.amplitude,
  },
  limit_up_1m: {
    label: '近1月涨停', unit: '次', group: 'limit', digits: 0,
    get: (s) => s.limitStats?.m1?.up,
  },
  limit_down_1m: {
    label: '近1月跌停', unit: '次', group: 'limit', digits: 0,
    get: (s) => s.limitStats?.m1?.down,
  },
  consecutive_up_days: {
    label: '连续上涨', unit: '天', group: 'technical', digits: 0,
    get: (s) => s.technicals?.consecutiveUpDays,
  },
  new_high_days: {
    label: '突破N日新高', unit: '日', group: 'technical', digits: 0,
    get: (s) => s.technicals?.newHighDays,
  },
};

export const FIELD_GROUPS = {
  fundamental: '基本面',
  quote: '行情',
  limit: '涨跌停',
  technical: '技术面',
};

export const OPERATORS = {
  between: { label: '区间', needsSecondValue: true, phrase: '位于' },
  gte: { label: '≥', needsSecondValue: false, phrase: '≥' },
  lte: { label: '≤', needsSecondValue: false, phrase: '≤' },
  gt: { label: '>', needsSecondValue: false, phrase: '>' },
  lt: { label: '<', needsSecondValue: false, phrase: '<' },
  eq: { label: '=', needsSecondValue: false, phrase: '=' },
};

export const LEVELS = {
  1: '关注',
  2: '重要',
  3: '强烈',
};

function trimNumber(value, digits = 2) {
  if (!isFiniteNumber(value)) return '—';
  const fixed = value.toFixed(digits);
  return fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

export function formatFieldValue(field, value) {
  const def = RULE_FIELDS[field];
  if (!def || !isFiniteNumber(value)) return '—';
  return `${trimNumber(value, def.digits)}${def.unit}`;
}

/** Human-readable condition, used by rule cards and trigger reasons. */
export function conditionText(condition) {
  const def = RULE_FIELDS[condition?.field];
  if (!def) return '未知条件';
  const op = OPERATORS[condition.operator];
  if (!op) return `${def.label} 未知运算`;
  if (condition.operator === 'between') {
    return `${def.label} ${trimNumber(condition.value, def.digits)}～${trimNumber(condition.value2, def.digits)}${def.unit}`;
  }
  return `${def.label} ${op.label} ${trimNumber(condition.value, def.digits)}${def.unit}`;
}

/** Compact one-line description of a whole rule. */
export function ruleSummary(rule) {
  const parts = (rule?.conditions || []).map(conditionText);
  return parts.length > 0 ? parts.join(' 且 ') : '未配置条件';
}

/** Validate one condition before it reaches the engine. */
export function validateCondition(condition) {
  if (!condition || typeof condition !== 'object') return '条件格式无效';
  if (!RULE_FIELDS[condition.field]) return '不支持的字段';
  if (!OPERATORS[condition.operator]) return '不支持的运算符';
  if (!isFiniteNumber(condition.value)) return '条件值必须是数字';
  if (condition.operator === 'between') {
    if (!isFiniteNumber(condition.value2)) return '区间条件需要结束值';
    if (condition.value > condition.value2) return '区间起始值不能大于结束值';
  }
  return null;
}

/** Validate a rule payload from the API. */
export function validateRule(rule) {
  if (!rule || typeof rule !== 'object') return '规则格式无效';
  if (typeof rule.name !== 'string' || rule.name.trim().length === 0) return '规则名称不能为空';
  if (rule.name.length > 40) return '规则名称不能超过 40 个字符';
  if (!Array.isArray(rule.conditions) || rule.conditions.length === 0) return '至少需要一个条件';
  if (rule.conditions.length > 8) return '单条规则最多 8 个条件';
  for (const condition of rule.conditions) {
    const error = validateCondition(condition);
    if (error) return error;
  }
  if (rule.level != null && !LEVELS[rule.level]) return '触发级别无效';
  return null;
}

/** Evaluate one condition against one stock snapshot. */
export function evaluateCondition(condition, stock) {
  const def = RULE_FIELDS[condition.field];
  const raw = def ? def.get(stock) : undefined;
  const actual = isFiniteNumber(raw) ? raw : null;
  const op = OPERATORS[condition.operator];
  let passed = false;
  if (actual != null && op) {
    switch (condition.operator) {
      case 'between':
        passed = actual >= condition.value && actual <= condition.value2;
        break;
      case 'gte':
        passed = actual >= condition.value;
        break;
      case 'lte':
        passed = actual <= condition.value;
        break;
      case 'gt':
        passed = actual > condition.value;
        break;
      case 'lt':
        passed = actual < condition.value;
        break;
      case 'eq':
        passed = Math.abs(actual - condition.value) < 1e-9;
        break;
      default:
        passed = false;
    }
  }
  return {
    field: condition.field,
    label: def?.label || condition.field,
    operator: condition.operator,
    value: condition.value,
    value2: condition.value2,
    unit: def?.unit || '',
    actual,
    actualText: formatFieldValue(condition.field, actual),
    text: conditionText(condition),
    passed,
  };
}

/** Evaluate every condition of one rule; all conditions must pass (AND). */
export function evaluateRule(rule, stock) {
  const evaluations = (rule.conditions || []).map((condition) => evaluateCondition(condition, stock));
  return {
    ruleId: rule.id,
    ruleName: rule.name,
    level: rule.level || 1,
    passed: evaluations.length > 0 && evaluations.every((item) => item.passed),
    evaluations,
    matched: evaluations.filter((item) => item.passed),
    failed: evaluations.filter((item) => !item.passed),
  };
}

/** Evaluate a list of rules and return the first passing one (rules are OR). */
export function evaluateRules(rules, stock) {
  const evaluated = (rules || []).filter((rule) => rule.enabled !== false).map((rule) => evaluateRule(rule, stock));
  const passed = evaluated.filter((item) => item.passed);
  return { passed: passed.length > 0, first: passed[0] || null, evaluated };
}

/** Whether a stock belongs to the monitoring pool. Exclusion always wins. */
export function computePoolMembership(stock, poolRules) {
  if (stock.deleted || stock.excluded) return false;
  if (stock.origin === 'manual') return true;
  return evaluateRules(poolRules, stock).passed;
}

/** Recompute and persist the derived `monitoring` flag on every stock. */
export function refreshMonitoring(stocks, poolRules) {
  let monitored = 0;
  for (const stock of stocks) {
    stock.monitoring = computePoolMembership(stock, poolRules);
    if (stock.monitoring) monitored += 1;
  }
  return monitored;
}

/** UI status chip: exclusion is the highest-priority state. */
export function stockStatus(stock) {
  if (stock.deleted) return 'deleted';
  if (stock.excluded) return 'excluded';
  if (stock.monitoring) return 'monitoring';
  return stock.origin === 'manual' ? 'manual' : 'auto';
}

export const STATUS_LABELS = {
  monitoring: '监控中',
  auto: '自动筛选',
  manual: '人工添加',
  excluded: '人工排除',
  deleted: '已删除',
};

/** Stable dedup key required by the product spec. */
export function buildDedupKey({ tradeDate, code, ruleId, level }) {
  return [tradeDate, code, ruleId, `L${level}`].join('|');
}

/**
 * Trigger reasons shown on the card and in the drawer. The list mirrors the
 * conditions the engine actually evaluated, so the UI never re-judges them.
 */
export function buildTriggerReasons({ stock, poolRules, ruleEvaluation, minute, settings, tradeDate }) {
  const reasons = [];
  if (stock.origin === 'manual') {
    reasons.push({
      field: 'pool',
      label: '股票池',
      actualText: '人工加入',
      text: '人工加入监控池，优先于自动筛选',
      passed: true,
    });
  } else {
    const pool = evaluateRules(poolRules, stock);
    if (pool.first) {
      for (const item of pool.first.matched) reasons.push({ ...item, source: 'pool', ruleName: pool.first.ruleName });
    }
  }
  for (const item of ruleEvaluation.matched) reasons.push({ ...item, source: 'monitor' });
  reasons.push({
    field: 'time',
    label: '监控时段',
    actualText: `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`,
    text: `当前时间 ${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}，位于 ${settings.startTime}–${settings.endTime}`,
    passed: true,
  });
  return { reasons, tradeDate };
}

/** A new opaque id for a rule. */
export function createRuleId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Normalize a rule received from the client into the stored shape. */
export function normalizeRule(raw, kind) {
  const prefix = kind === 'pool' ? 'pool' : 'mon';
  return {
    id: typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length <= 64 ? raw.id : createRuleId(prefix),
    name: String(raw.name || '').trim().slice(0, 40),
    enabled: raw.enabled !== false,
    match: 'all',
    level: kind === 'monitor' ? Number(raw.level) || 1 : undefined,
    window: kind === 'monitor'
      ? {
          start: /^\d{2}:\d{2}$/.test(raw.window?.start) ? raw.window.start : '14:00',
          end: /^\d{2}:\d{2}$/.test(raw.window?.end) ? raw.window.end : '15:00',
        }
      : undefined,
    conditions: (raw.conditions || []).map((condition) => ({
      field: condition.field,
      operator: condition.operator,
      value: Number(condition.value),
      ...(condition.operator === 'between' ? { value2: Number(condition.value2) } : {}),
    })),
    note: typeof raw.note === 'string' ? raw.note.slice(0, 120) : '',
    updatedAt: new Date().toISOString(),
  };
}
