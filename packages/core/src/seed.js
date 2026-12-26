/**
 * Rich demo dataset.
 *
 * Every number below is mock data shaped like a real A-share snapshot: the UI
 * must be able to demonstrate the complete workflow (pool membership, rule
 * hits, dedup, read/unread, AI summaries) without any network access.
 */

import {
  dateKeyOf,
  parseHHMM,
  previousTradingDateKey,
  round2,
} from './market.js';
import {
  buildDedupKey,
  buildTriggerReasons,
  evaluateRule,
  refreshMonitoring,
} from './rule-engine.js';

const at = (dateKey, hhmm) => new Date(`${dateKey}T${hhmm}:00+08:00`).toISOString();

/** A compact stock definition; runtime snapshots are derived from it. */
const DEFS = [
  // ---- auto-screened, currently in the monitoring pool ----
  {
    code: '601225', name: '陕西煤业', industry: '煤炭', board: 'main', price: 25.6, changePct: 2.35,
    marketCap: 2450, floatRatio: 0.72, dividendYield: 6.85, peTtm: 9.8, pb: 2.1, roe: 22.4,
    amount: 18.6, turnover: 0.85, volumeRatio: 1.86, openGap: 0.22, upDays: 3, newHighDays: 20,
    limits: [[0, 0], [2, 0], [3, 0], [6, 0]],
    tags: ['高股息', '煤炭'], note: '股息率维持高位，关注煤价与长协履约。',
  },
  {
    code: '601006', name: '大秦铁路', industry: '铁路公路', board: 'main', price: 6.85, changePct: 1.62,
    marketCap: 1180, floatRatio: 0.78, dividendYield: 5.62, peTtm: 10.2, pb: 1.1, roe: 10.8,
    amount: 6.4, turnover: 0.45, volumeRatio: 1.12, openGap: -0.12, upDays: 1, newHighDays: 0,
    limits: [[0, 0], [0, 0], [1, 0], [2, 0]],
    tags: ['高股息', '防御'], note: '运量稳定，作为组合防御仓观察。',
  },
  {
    code: '000651', name: '格力电器', industry: '家用电器', board: 'main', price: 42.3, changePct: 2.81,
    marketCap: 2380, floatRatio: 0.92, dividendYield: 5.1, peTtm: 8.6, pb: 2.4, roe: 28.6,
    amount: 21.3, turnover: 1.12, volumeRatio: 1.74, openGap: 0.36, upDays: 2, newHighDays: 8,
    limits: [[0, 0], [1, 0], [2, 0], [4, 0]],
    tags: ['高股息', '白电'], note: '低估值高分红，跟踪空调内销与渠道库存。',
  },
  {
    code: '600887', name: '伊利股份', industry: '食品饮料', board: 'main', price: 28.45, changePct: 0.92,
    marketCap: 1920, floatRatio: 0.96, dividendYield: 3.65, peTtm: 18.4, pb: 3.1, roe: 17.9,
    amount: 9.8, turnover: 0.58, volumeRatio: 0.96, openGap: 0.08, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['高股息', '消费'], note: '乳制品龙头，关注原奶成本与费用投放。',
  },
  {
    code: '600585', name: '海螺水泥', industry: '建筑材料', board: 'main', price: 24.8, changePct: 2.14,
    marketCap: 1320, floatRatio: 0.82, dividendYield: 4.42, peTtm: 12.8, pb: 0.9, roe: 7.2,
    amount: 8.1, turnover: 0.74, volumeRatio: 1.38, openGap: 0.18, upDays: 1, newHighDays: 0,
    limits: [[0, 0], [0, 0], [1, 0], [2, 0]],
    tags: ['高股息', '周期'], note: 'PB 处于历史低位，关注基建实物工作量。',
  },
  {
    code: '601919', name: '中远海控', industry: '交通运输', board: 'main', price: 14.2, changePct: 3.92,
    marketCap: 2280, floatRatio: 0.68, dividendYield: 7.2, peTtm: 7.4, pb: 1.6, roe: 21.5,
    amount: 32.7, turnover: 1.86, volumeRatio: 2.42, openGap: 0.52, upDays: 4, newHighDays: 15,
    limits: [[0, 1], [3, 1], [5, 2], [9, 4]],
    tags: ['高股息', '航运'], note: '运价弹性大，股息率高但周期波动明显。',
  },
  {
    code: '601668', name: '中国建筑', industry: '建筑装饰', board: 'main', price: 5.62, changePct: 1.18,
    marketCap: 2350, floatRatio: 0.72, dividendYield: 4.85, peTtm: 4.6, pb: 0.6, roe: 12.4,
    amount: 7.9, turnover: 0.35, volumeRatio: 0.88, openGap: 0.0, upDays: 1, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['高股息', '中特估'], note: '低估值建筑央企，关注订单与现金流。',
  },
  {
    code: '600019', name: '宝钢股份', industry: '钢铁', board: 'main', price: 6.72, changePct: 2.6,
    marketCap: 1480, floatRatio: 0.86, dividendYield: 5.02, peTtm: 11.2, pb: 0.8, roe: 7.8,
    amount: 12.4, turnover: 0.92, volumeRatio: 1.68, openGap: 0.24, upDays: 2, newHighDays: 3,
    limits: [[0, 0], [1, 0], [2, 0], [3, 1]],
    tags: ['高股息', '钢铁'], note: '板材龙头，跟踪钢价与铁矿石成本。',
  },
  {
    code: '600011', name: '华能国际', industry: '公用事业', board: 'main', price: 7.85, changePct: 0.64,
    marketCap: 1210, floatRatio: 0.55, dividendYield: 4.1, peTtm: 13.6, pb: 1.3, roe: 9.8,
    amount: 5.6, turnover: 0.52, volumeRatio: 0.84, openGap: 0.05, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['高股息', '电力'], note: '火电盈利改善，关注电价与煤价剪刀差。',
  },
  {
    code: '000338', name: '潍柴动力', industry: '汽车零部件', board: 'main', price: 16.3, changePct: 1.82,
    marketCap: 1420, floatRatio: 0.84, dividendYield: 3.85, peTtm: 12.9, pb: 2.0, roe: 15.6,
    amount: 10.2, turnover: 0.78, volumeRatio: 1.24, openGap: 0.14, upDays: 1, newHighDays: 2,
    limits: [[0, 0], [0, 0], [1, 0], [2, 0]],
    tags: ['高股息', '重卡'], note: '重卡与发动机龙头，关注出口与天然气重卡渗透率。',
  },
  {
    code: '000895', name: '双汇发展', industry: '食品饮料', board: 'main', price: 26.7, changePct: 0.42,
    marketCap: 1020, floatRatio: 0.88, dividendYield: 5.2, peTtm: 16.2, pb: 4.0, roe: 25.2,
    amount: 3.4, turnover: 0.34, volumeRatio: 0.72, openGap: -0.06, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['高股息', '消费'], note: '肉制品龙头，关注猪价与渠道改革。',
  },
  {
    code: '002304', name: '洋河股份', industry: '食品饮料', board: 'main', price: 78.5, changePct: 1.12,
    marketCap: 1180, floatRatio: 0.7, dividendYield: 4.32, peTtm: 14.5, pb: 2.6, roe: 19.8,
    amount: 6.7, turnover: 0.56, volumeRatio: 0.94, openGap: 0.1, upDays: 1, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['高股息', '白酒'], note: '次高端白酒，关注省内竞争与库存。',
  },
  {
    code: '000858', name: '五粮液', industry: '食品饮料', board: 'main', price: 128.6, changePct: 2.22,
    marketCap: 4750, floatRatio: 0.68, dividendYield: 3.52, peTtm: 17.8, pb: 4.4, roe: 26.4,
    amount: 18.9, turnover: 0.62, volumeRatio: 1.46, openGap: 0.28, upDays: 2, newHighDays: 5,
    limits: [[0, 0], [1, 0], [2, 0], [4, 0]],
    tags: ['高股息', '白酒'], note: '高端白酒，关注批价与春节备货。',
  },
  {
    code: '601766', name: '中国中车', industry: '机械设备', board: 'main', price: 7.95, changePct: 0.86,
    marketCap: 2180, floatRatio: 0.62, dividendYield: 3.62, peTtm: 15.2, pb: 1.4, roe: 10.1,
    amount: 6.2, turnover: 0.38, volumeRatio: 0.9, openGap: 0.02, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['高股息', '高端制造'], note: '轨交装备龙头，关注动车组招标。',
  },
  {
    code: '601186', name: '中国铁建', industry: '建筑装饰', board: 'main', price: 8.35, changePct: 1.42,
    marketCap: 1120, floatRatio: 0.66, dividendYield: 4.72, peTtm: 4.2, pb: 0.5, roe: 11.6,
    amount: 5.1, turnover: 0.48, volumeRatio: 1.02, openGap: 0.06, upDays: 1, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['高股息', '中特估'], note: '低估值建筑央企，关注海外订单。',
  },
  {
    code: '601800', name: '中国交建', industry: '建筑装饰', board: 'main', price: 9.1, changePct: 2.44,
    marketCap: 1460, floatRatio: 0.6, dividendYield: 4.02, peTtm: 6.4, pb: 0.7, roe: 10.8,
    amount: 9.4, turnover: 0.68, volumeRatio: 1.58, openGap: 0.3, upDays: 2, newHighDays: 4,
    limits: [[0, 0], [1, 0], [1, 0], [2, 0]],
    tags: ['高股息', '基建'], note: '基建央企，关注化债与应收账款。',
  },

  // ---- manually added, monitored regardless of screening ----
  {
    code: '600519', name: '贵州茅台', industry: '白酒', board: 'main', price: 1620, changePct: 3.45,
    marketCap: 20350, floatRatio: 0.98, dividendYield: 3.12, peTtm: 24.8, pb: 8.1, roe: 31.2,
    amount: 68.4, turnover: 0.32, volumeRatio: 1.82, openGap: 0.42, upDays: 3, newHighDays: 12,
    limits: [[0, 0], [2, 0], [3, 0], [6, 0]],
    origin: 'manual', tags: ['核心资产', '白酒'], note: '人工加入：观察高端白酒批价与分红节奏。',
  },
  {
    code: '300750', name: '宁德时代', industry: '电池', board: 'chinext', price: 248, changePct: 3.1,
    marketCap: 11200, floatRatio: 0.82, dividendYield: 1.18, peTtm: 22.6, pb: 5.2, roe: 22.8,
    amount: 96.2, turnover: 1.42, volumeRatio: 1.96, openGap: 0.38, upDays: 2, newHighDays: 6,
    limits: [[0, 0], [1, 0], [2, 0], [5, 1]],
    origin: 'manual', tags: ['新能源', '权重'], note: '人工加入：跟踪海外订单与储能放量。',
  },
  {
    code: '002594', name: '比亚迪', industry: '汽车整车', board: 'main', price: 268.5, changePct: 1.72,
    marketCap: 9100, floatRatio: 0.72, dividendYield: 0.95, peTtm: 28.4, pb: 5.8, roe: 20.4,
    amount: 54.8, turnover: 0.92, volumeRatio: 1.18, openGap: 0.2, upDays: 1, newHighDays: 2,
    limits: [[0, 0], [0, 0], [1, 0], [3, 0]],
    origin: 'manual', tags: ['新能源', '整车'], note: '人工加入：关注月度销量与出口结构。',
  },

  // ---- manually excluded (highest priority) ----
  {
    code: '000002', name: '万科A', industry: '房地产', board: 'main', price: 7.2, changePct: -1.85,
    marketCap: 720, floatRatio: 0.85, dividendYield: 0, peTtm: -6.2, pb: 0.4, roe: -3.2,
    amount: 5.2, turnover: 0.74, volumeRatio: 1.12, openGap: -0.2, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 2], [0, 3], [2, 6]],
    excluded: true, exclusionReason: '连续亏损且不分红，人工排除。',
    tags: ['地产', '风险'], note: '连续亏损且不分红，人工排除。',
  },
  {
    code: '601899', name: '紫金矿业', industry: '有色金属', board: 'main', price: 18.9, changePct: 2.85,
    marketCap: 4980, floatRatio: 0.76, dividendYield: 1.62, peTtm: 14.8, pb: 3.2, roe: 21.6,
    amount: 42.5, turnover: 1.34, volumeRatio: 2.1, openGap: 0.34, upDays: 2, newHighDays: 8,
    limits: [[0, 0], [2, 0], [4, 1], [7, 2]],
    excluded: true, exclusionReason: '股息率低于池阈值，人工排除。',
    tags: ['有色', '周期'], note: '股息率低于池阈值，人工排除。',
  },

  // ---- soft-deleted ----
  {
    code: '600050', name: '中国联通', industry: '通信服务', board: 'main', price: 5.42, changePct: 0.74,
    marketCap: 1720, floatRatio: 0.62, dividendYield: 2.82, peTtm: 16.8, pb: 1.2, roe: 7.4,
    amount: 8.8, turnover: 0.56, volumeRatio: 0.9, openGap: 0.02, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    deleted: true, tags: ['通信'], note: '已从股票池删除，可在“已删除”中恢复。',
  },

  // ---- previously auto-screened, now failing the dividend threshold ----
  {
    code: '601985', name: '中国核电', industry: '公用事业', board: 'main', price: 9.85, changePct: 0.3,
    marketCap: 1900, floatRatio: 0.58, dividendYield: 2.05, peTtm: 16.5, pb: 1.9, roe: 9.2,
    amount: 7.4, turnover: 0.42, volumeRatio: 0.78, openGap: -0.04, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['核电', '观察'], note: '上期自动入池；本期股息率低于 3%，已暂停监控。',
  },
  {
    code: '600031', name: '三一重工', industry: '工程机械', board: 'main', price: 19.6, changePct: 0.55,
    marketCap: 1820, floatRatio: 0.78, dividendYield: 2.32, peTtm: 18.2, pb: 2.6, roe: 14.8,
    amount: 11.6, turnover: 0.64, volumeRatio: 0.88, openGap: 0.08, upDays: 0, newHighDays: 0,
    limits: [[0, 0], [0, 0], [0, 0], [1, 0]],
    tags: ['机械', '观察'], note: '上期自动入池；本期股息率低于 3%，已暂停监控。',
  },
];

/** Extra names available in the “add stock” search, not preloaded into the pool. */
const EXTRA_CATALOG = [
  { code: '600036', name: '招商银行', industry: '银行', board: 'main', price: 42.8, changePct: 1.2, marketCap: 10800, dividendYield: 4.62, peTtm: 6.5, pb: 0.95, roe: 15.2, amount: 28.4, turnover: 0.62, volumeRatio: 1.18, openGap: 0.1 },
  { code: '601318', name: '中国平安', industry: '保险', board: 'main', price: 58.6, changePct: 0.8, marketCap: 10700, dividendYield: 5.2, peTtm: 8.2, pb: 1.05, roe: 12.8, amount: 31.2, turnover: 0.52, volumeRatio: 1.02, openGap: 0.04 },
  { code: '600941', name: '中国移动', industry: '通信服务', board: 'main', price: 112.5, changePct: 0.5, marketCap: 24000, dividendYield: 4.4, peTtm: 15.6, pb: 1.6, roe: 10.4, amount: 18.6, turnover: 0.28, volumeRatio: 0.92, openGap: 0.0 },
  { code: '600900', name: '长江电力', industry: '公用事业', board: 'main', price: 29.8, changePct: 0.6, marketCap: 7290, dividendYield: 3.1, peTtm: 20.4, pb: 3.2, roe: 15.8, amount: 16.2, turnover: 0.32, volumeRatio: 0.86, openGap: 0.03 },
  { code: '601088', name: '中国神华', industry: '煤炭', board: 'main', price: 42.6, changePct: 1.4, marketCap: 8460, dividendYield: 5.8, peTtm: 12.6, pb: 1.9, roe: 15.6, amount: 22.8, turnover: 0.38, volumeRatio: 1.24, openGap: 0.12 },
  { code: '000333', name: '美的集团', industry: '家用电器', board: 'main', price: 76.2, changePct: 1.1, marketCap: 5820, dividendYield: 4.0, peTtm: 13.8, pb: 2.9, roe: 22.4, amount: 24.6, turnover: 0.56, volumeRatio: 1.08, openGap: 0.08 },
  { code: '600276', name: '恒瑞医药', industry: '化学制药', board: 'main', price: 52.4, changePct: 2.2, marketCap: 3340, dividendYield: 0.4, peTtm: 48.2, pb: 7.4, roe: 16.2, amount: 19.4, turnover: 0.74, volumeRatio: 1.62, openGap: 0.16 },
  { code: '000001', name: '平安银行', industry: '银行', board: 'main', price: 11.8, changePct: 0.9, marketCap: 2290, dividendYield: 5.6, peTtm: 5.2, pb: 0.55, roe: 11.2, amount: 14.8, turnover: 0.68, volumeRatio: 1.04, openGap: 0.05 },
  { code: '600030', name: '中信证券', industry: '证券', board: 'main', price: 30.6, changePct: 1.6, marketCap: 4530, dividendYield: 2.2, peTtm: 16.8, pb: 1.5, roe: 9.4, amount: 36.2, turnover: 0.82, volumeRatio: 1.34, openGap: 0.1 },
  { code: '601888', name: '中国中免', industry: '旅游零售', board: 'main', price: 68.4, changePct: 2.8, marketCap: 1410, dividendYield: 1.8, peTtm: 22.4, pb: 2.8, roe: 12.6, amount: 21.6, turnover: 1.48, volumeRatio: 1.86, openGap: 0.26 },
  { code: '600309', name: '万华化学', industry: '化工', board: 'main', price: 78.2, changePct: 1.9, marketCap: 2450, dividendYield: 3.2, peTtm: 14.6, pb: 2.4, roe: 17.2, amount: 17.2, turnover: 0.72, volumeRatio: 1.28, openGap: 0.14 },
  { code: '002415', name: '海康威视', industry: '安防', board: 'main', price: 32.4, changePct: 1.2, marketCap: 2980, dividendYield: 2.4, peTtm: 20.8, pb: 3.6, roe: 18.4, amount: 12.6, turnover: 0.42, volumeRatio: 1.06, openGap: 0.06 },
  { code: '601012', name: '隆基绿能', industry: '光伏', board: 'main', price: 18.6, changePct: 3.4, marketCap: 1410, dividendYield: 0.8, peTtm: -18.2, pb: 1.8, roe: -6.4, amount: 28.4, turnover: 1.96, volumeRatio: 2.24, openGap: 0.32 },
  { code: '000725', name: '京东方A', industry: '面板', board: 'main', price: 4.35, changePct: 1.5, marketCap: 1630, dividendYield: 1.4, peTtm: 24.6, pb: 1.1, roe: 4.8, amount: 16.8, turnover: 1.04, volumeRatio: 1.42, openGap: 0.08 },
  { code: '600104', name: '上汽集团', industry: '汽车整车', board: 'main', price: 15.8, changePct: 0.7, marketCap: 1830, dividendYield: 3.6, peTtm: 12.4, pb: 0.65, roe: 5.2, amount: 9.2, turnover: 0.48, volumeRatio: 0.94, openGap: 0.02 },
];

/** Initial pool rules: market cap 50–5000 亿 and dividend yield ≥ 3%. */
export const INITIAL_POOL_RULES = [
  {
    id: 'pool_dividend',
    name: '高股息价值池',
    enabled: true,
    match: 'all',
    conditions: [
      { field: 'market_cap', operator: 'between', value: 50, value2: 5000 },
      { field: 'dividend_yield', operator: 'gte', value: 3 },
    ],
    note: '市值 50～5000 亿元且股息率不低于 3%。人工排除始终优先。',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pool_quality',
    name: '低估值质量增强',
    enabled: false,
    match: 'all',
    conditions: [
      { field: 'pe_ttm', operator: 'between', value: 4, value2: 15 },
      { field: 'roe', operator: 'gte', value: 10 },
    ],
    note: '示例扩展规则，默认关闭；启用后与高股息规则为“或”关系。',
    updatedAt: new Date().toISOString(),
  },
];

/** Initial realtime monitor rules. */
export const INITIAL_MONITOR_RULES = [
  {
    id: 'mon_gain',
    name: '盘中涨幅异动',
    enabled: true,
    match: 'all',
    level: 1,
    window: { start: '14:00', end: '15:00' },
    conditions: [{ field: 'change_pct', operator: 'between', value: 2, value2: 6 }],
    note: '14:00 后涨幅进入 2%～6% 区间时播报，同一股票同一规则每日只播报一次。',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'mon_volume',
    name: '放量上攻',
    enabled: true,
    match: 'all',
    level: 2,
    window: { start: '14:00', end: '15:00' },
    conditions: [
      { field: 'change_pct', operator: 'between', value: 2, value2: 6 },
      { field: 'volume_ratio', operator: 'gte', value: 1.5 },
    ],
    note: '涨幅进入区间且量比 ≥1.5，标记为重要级别。',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'mon_breakout',
    name: '放量突破日内高点',
    enabled: false,
    match: 'all',
    level: 2,
    window: { start: '14:00', end: '15:00' },
    conditions: [
      { field: 'change_pct', operator: 'gte', value: 1.5 },
      { field: 'amplitude', operator: 'gte', value: 3 },
    ],
    note: '技术面示例规则，默认关闭；字段注册表已支持振幅、量比、涨停次数等扩展。',
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_SETTINGS = {
  monitorEnabled: true,
  autoStart: true,
  startTime: '14:00',
  endTime: '15:00',
  intervalSeconds: 60,
  aiMode: 'first_per_day',
  aiModel: 'deepseek-chat',
  inAppNotify: true,
  desktopNotify: false,
  desktopPermission: 'default',
  provider: 'mock',
  quoteDelayToleranceSeconds: 120,
  reviewEnabled: true,
  feishuEnabled: true,
  feishuNotifyEvents: true,
  feishuNotifyReviews: true,
};

const AI_TEXT = {
  '600519': {
    summary: '贵州茅台午后涨幅扩大至 3.45%，价格站上 1620 元。高端白酒板块同步走强，市场对春节备货与批价企稳的预期升温；公司现金流与分红能力仍是估值的主要支撑。',
    points: [
      '涨幅进入监控区间，属于规则引擎判定的盘中异动，AI 不参与条件判断。',
      '市值 20350 亿元，不满足自动池上限；本次是人工加入后进入监控。',
      '股息率 3.12%，换手率仅 0.32%，筹码结构相对稳定。',
    ],
    risk: '高端白酒需求恢复不及预期或批价回落，可能压制估值与分红预期。',
  },
  '000651': {
    summary: '格力电器上涨 2.81%，白电板块跟随大盘走强。当前股息率 5.10%、PE 8.6 倍，低估值高分红特征仍是资金关注点；量比 1.74，成交较近期均值放大。',
    points: [
      '市值 2380 亿元、股息率 5.10%，完整满足高股息价值池条件。',
      '量比 1.74，价格与成交量同步走强，属于量价共振。',
      '近 1 个月涨停 1 次、跌停 0 次，波动相对温和。',
    ],
    risk: '空调内销与地产竣工链偏弱，原材料价格波动可能影响毛利率。',
  },
  '000858': {
    summary: '五粮液上涨 2.22%，市值 4750 亿元，处于自动筛选上限之内。股息率 3.52%、PE 17.8 倍，估值在白酒龙头中相对温和；今日量比 1.46，资金活跃度提升。',
    points: [
      '市值与股息率同时满足高股息价值池条件。',
      '涨幅 2.22%，刚进入 2%～6% 监控区间。',
      '近 1 个月涨停 1 次，股性温和，适合作为消费仓观察。',
    ],
    risk: '白酒动销与渠道库存去化不及预期。',
  },
  '601225': {
    summary: '陕西煤业上涨 2.35%，量比达到 1.86，先后触发“盘中涨幅异动”和“放量上攻”两条规则。公司股息率 6.85%、PE 9.8 倍，高股息属性在震荡市中具备防御价值；近 1 个月已有 2 次涨停，活跃度高于煤炭板块平均。',
    points: [
      '价格与成交量同步走强，是典型的量价共振信号。',
      '市值 2450 亿元、股息率 6.85%，完整满足高股息价值池条件。',
      '近 1 个月涨停 2 次、跌停 0 次，波动主要向上。',
    ],
    risk: '动力煤价格回落、长协履约价格调整以及安全生产事件。',
  },
  '600585': {
    summary: '海螺水泥上涨 2.14%，水泥板块出现低位修复。公司 PB 仅 0.9 倍、股息率 4.42%，估值处于历史偏低区间；今日成交额 8.1 亿元，量比 1.38，修复伴随温和放量。',
    points: [
      '涨幅进入 2%～6% 区间，触发盘中异动规则。',
      'PB 0.9 倍、股息率 4.42%，属于低估值高股息组合。',
      '近 1 个月无涨停、无跌停，股价弹性有限。',
    ],
    risk: '地产投资与基建实物工作量不及预期，水泥价格继续下行。',
  },
  '601919': {
    summary: '中远海控上涨 3.92%，触发重要级别播报。公司股息率 7.20%，在航运周期股中分红吸引力突出；今日量比 2.42、成交额 32.7 亿元，资金关注度显著提升，近 1 个月已有 3 次涨停、1 次跌停，波动较大。',
    points: [
      '涨幅 3.92%，接近监控区间上沿但仍未超过 6%。',
      '量比 2.42，成交显著放大，属于重要级别量价异动。',
      '近 1 个月 3 次涨停、1 次跌停，周期股波动风险偏高。',
    ],
    risk: '集运运价回落、地缘局势缓和导致运力重新释放。',
  },
  '300750': {
    summary: '宁德时代上涨 3.10%，创业板权重股走强带动新能源板块情绪。公司市值 11200 亿元，本次为人工加入监控；PE 22.6 倍、ROE 22.8%，估值与盈利质量仍具吸引力，量比 1.96 显示资金明显回流。',
    points: [
      '人工加入监控池，不依赖自动筛选条件。',
      '量比 1.96，成交活跃度高于近期均值。',
      '近 1 个月涨停 1 次、跌停 0 次，创业板 20% 涨跌幅制度下波动更大。',
    ],
    risk: '动力电池价格竞争、海外贸易政策与产能利用率波动。',
  },
  '601800': {
    summary: '中国交建上涨 2.44%，建筑央企板块盘中拉升。公司 PE 6.4 倍、PB 0.7 倍、股息率 4.02%，低估值与“中特估”逻辑叠加；今日量比 1.58，成交额 9.4 亿元，较近期均值放大。',
    points: [
      '市值 1460 亿元、股息率 4.02%，满足自动池条件。',
      '量比 1.58，价格与成交同步改善。',
      '近 1 个月涨停 1 次，估值处于建筑央企低位。',
    ],
    risk: '基建投资增速放缓、地方化债进度不及预期及应收账款风险。',
  },
  '601006': {
    summary: '大秦铁路上涨 2.12%，铁路运输板块防御属性凸显。股息率 5.62%、PE 10.2 倍，运量维持稳定；本次触发属于涨幅区间内的常规异动。',
    points: ['涨幅刚进入监控区间。', '高股息与低波动特征适合防御观察。', '近 1 个月无涨跌停。'],
    risk: '煤炭运量下滑或运价政策调整。',
  },
  '600019': {
    summary: '宝钢股份上涨 2.73%，钢铁板块受稳增长预期带动。股息率 5.02%、PB 0.8 倍，估值处于低位；量比 1.68，资金参与度提升。',
    points: ['涨幅与量比同步走强。', '市值 1480 亿元、股息率 5.02%，满足自动池条件。', '近 1 个月涨停 1 次。'],
    risk: '钢材需求与价格回落、铁矿石成本上升。',
  },
  '002304': {
    summary: '洋河股份上涨 2.05%，白酒板块低估值品种补涨。股息率 4.32%、PE 14.5 倍，估值低于高端龙头；成交温和放大。',
    points: ['涨幅刚进入 2%～6% 区间。', '高股息与低估值兼具。', '近 1 个月无涨跌停，股性偏弱。'],
    risk: '省内市场竞争加剧、渠道库存压力。',
  },
};

function analysisFor(code, status = 'ready') {
  if (status === 'skipped') {
    return {
      status: 'skipped',
      provider: 'none',
      model: null,
      summary: null,
      points: [],
      risk: null,
      reason: '按“每只股票每天首次触发”策略跳过：今日已生成过该股票的 AI 分析。',
      generatedAt: null,
    };
  }
  const text = AI_TEXT[code] || {
    summary: '规则引擎检测到盘中异动，相关行情与基本面数据已整理完毕，等待 DeepSeek 接入后生成更完整的解读。',
    points: ['条件由规则引擎判定，AI 仅负责解释。'],
    risk: '请结合公司公告与行业信息独立判断。',
  };
  return {
    status: 'ready',
    provider: 'mock',
    model: 'deepseek-chat (demo)',
    summary: text.summary,
    points: text.points,
    risk: text.risk,
    reason: null,
    generatedAt: new Date().toISOString(),
  };
}

function historyStats(limits) {
  const [d5, m1, m3, y1] = limits || [[0, 0], [0, 0], [0, 0], [0, 0]];
  return {
    d5: { up: d5[0], down: d5[1] },
    m1: { up: m1[0], down: m1[1] },
    m3: { up: m3[0], down: m3[1] },
    y1: { up: y1[0], down: y1[1] },
  };
}

function buildSpark(prevClose, price, code) {
  let seed = 0;
  for (let index = 0; index < code.length; index += 1) seed = (seed * 31 + code.charCodeAt(index)) % 997;
  return Array.from({ length: 40 }, (_, index) => {
    const progress = index / 39;
    const wave = Math.sin(index / 3.2 + seed) * prevClose * 0.0032;
    return round2(prevClose + (price - prevClose) * progress + wave * Math.sin(Math.PI * progress));
  });
}

/** Build one runtime stock snapshot from a catalog-like definition. */
export function createStock(def, tradeDate, now = new Date()) {
  const prevClose = round2(def.price / (1 + (def.changePct || 0) / 100));
  const openGap = Number(def.openGap || 0);
  const open = round2(prevClose * (1 + openGap / 100));
  const high = round2(Math.max(def.price, open) * (1 + Math.abs(def.changePct || 0) * 0.0015 + 0.003));
  const low = round2(Math.min(def.price, open) * (1 - Math.abs(def.changePct || 0) * 0.0012 - 0.004));
  return {
    code: def.code,
    name: def.name,
    industry: def.industry,
    board: def.board || 'main',
    prevClose,
    seedChange: def.changePct || 0,
    openGapPct: openGap,
    baseAmount: def.amount || 6,
    baseTurnover: def.turnover || 0.6,
    baseVolumeRatio: def.volumeRatio || 1.1,
    origin: def.origin === 'manual' ? 'manual' : 'auto',
    deleted: Boolean(def.deleted),
    excluded: Boolean(def.excluded),
    exclusionReason: def.exclusionReason || '',
    monitoring: false,
    tags: Array.isArray(def.tags) ? [...def.tags] : [],
    note: def.note || '',
    addedAt: at(tradeDate, '09:12'),
    updatedAt: now.toISOString(),
    quote: {
      price: round2(def.price),
      prevClose,
      open,
      high,
      low,
      changePct: round2(def.changePct || 0),
      amount: round2(def.amount || 6),
      turnoverRate: round2(def.turnover || 0.6),
      volumeRatio: round2(def.volumeRatio || 1.1),
      amplitude: round2(((high - low) / prevClose) * 100),
      updatedAt: now.toISOString(),
      tradeDate,
    },
    fundamentals: {
      marketCap: round2(def.marketCap),
      floatMarketCap: round2(def.marketCap * (def.floatRatio || 0.75)),
      dividendYield: round2(def.dividendYield || 0),
      peTtm: round2(def.peTtm || 0),
      pb: round2(def.pb || 0),
      roe: round2(def.roe || 0),
      industry: def.industry,
      reportDate: '2026-09-30',
    },
    limitStats: historyStats(def.limits),
    technicals: {
      consecutiveUpDays: def.upDays || 0,
      newHighDays: def.newHighDays || 0,
    },
    spark: buildSpark(prevClose, round2(def.price), def.code),
    timeline: [],
  };
}

export function buildTimeline(stock, tradeDate) {
  const change = stock.quote.changePct;
  const direction = change >= 0 ? '上涨' : '下跌';
  return [
    {
      id: `${stock.code}-open`,
      at: at(tradeDate, '09:30'),
      type: 'price',
      title: '开盘',
      text: `开盘价 ${stock.quote.open.toFixed(2)} 元，较昨收${direction} ${Math.abs(((stock.quote.open / stock.prevClose) - 1) * 100).toFixed(2)}%。`,
    },
    {
      id: `${stock.code}-morning`,
      at: at(tradeDate, '10:30'),
      type: 'volume',
      title: '上午成交',
      text: `成交额约 ${(stock.quote.amount * 0.46).toFixed(1)} 亿元，量比 ${stock.quote.volumeRatio.toFixed(2)}，换手率 ${(stock.quote.turnoverRate * 0.48).toFixed(2)}%。`,
    },
    {
      id: `${stock.code}-noon`,
      at: at(tradeDate, '11:30'),
      type: 'price',
      title: '午间收盘',
      text: `上午收于 ${stock.quote.price.toFixed(2)} 元附近，日内最高 ${stock.quote.high.toFixed(2)} 元、最低 ${stock.quote.low.toFixed(2)} 元。`,
    },
    {
      id: `${stock.code}-pm`,
      at: at(tradeDate, '13:30'),
      type: 'volume',
      title: '午后量能',
      text: `午后成交额累计 ${stock.quote.amount.toFixed(1)} 亿元，量比 ${stock.quote.volumeRatio.toFixed(2)}，${stock.quote.volumeRatio >= 1.5 ? '放量明显' : '量能平稳'}。`,
    },
  ];
}

function seedEvents(state, tradeDate, stocksByCode, poolRules, monitorRules, settings, now) {
  const today = [
    { code: '600519', ruleId: 'mon_gain', hhmm: '14:01', changePct: 3.45, read: true, analyze: true },
    { code: '000651', ruleId: 'mon_gain', hhmm: '14:03', changePct: 2.81, read: true, analyze: true },
    { code: '000858', ruleId: 'mon_gain', hhmm: '14:05', changePct: 2.22, read: false, analyze: true },
    { code: '601225', ruleId: 'mon_gain', hhmm: '14:07', changePct: 2.35, read: false, analyze: true },
    { code: '300750', ruleId: 'mon_gain', hhmm: '14:08', changePct: 3.1, read: true, analyze: true },
    { code: '601225', ruleId: 'mon_volume', hhmm: '14:09', changePct: 2.42, volumeRatio: 1.92, read: true, analyze: false },
    { code: '600585', ruleId: 'mon_gain', hhmm: '14:11', changePct: 2.14, read: true, analyze: true },
    { code: '601919', ruleId: 'mon_gain', hhmm: '14:13', changePct: 3.92, read: false, analyze: true },
    { code: '601800', ruleId: 'mon_gain', hhmm: '14:16', changePct: 2.44, read: false, analyze: true },
  ];
  const yesterday = [
    { code: '601006', ruleId: 'mon_gain', hhmm: '14:22', changePct: 2.12, read: true, analyze: true },
    { code: '600019', ruleId: 'mon_gain', hhmm: '14:35', changePct: 2.73, read: true, analyze: true },
    { code: '002304', ruleId: 'mon_gain', hhmm: '14:41', changePct: 2.05, read: true, analyze: true },
  ];

  const events = [];
  const notifications = [];
  const yesterdayKey = previousTradingDateKey(now);

  const addOne = (spec, dateKey) => {
    const stock = stocksByCode.get(spec.code);
    const rule = monitorRules.find((item) => item.id === spec.ruleId);
    if (!stock || !rule) return;
    const eventPrice = round2(stock.prevClose * (1 + spec.changePct / 100));
    const tempStock = {
      ...stock,
      quote: {
        ...stock.quote,
        price: eventPrice,
        changePct: spec.changePct,
        high: round2(Math.max(eventPrice, stock.quote.high)),
        low: round2(Math.min(eventPrice, stock.quote.low)),
        volumeRatio: spec.volumeRatio || stock.quote.volumeRatio,
      },
    };
    const ruleEvaluation = evaluateRule(rule, tempStock);
    const { reasons } = buildTriggerReasons({
      stock: tempStock,
      poolRules,
      ruleEvaluation,
      minute: parseHHMM(spec.hhmm),
      settings,
      tradeDate: dateKey,
    });
    const triggeredAt = at(dateKey, spec.hhmm);
    const level = rule.level || 1;
    const id = `evt_${dateKey}_${spec.code}_${rule.id}`;
    const analysis = analysisFor(spec.code, spec.analyze ? 'ready' : 'skipped');
    if (analysis.generatedAt) analysis.generatedAt = triggeredAt;
    const event = {
      id,
      dedupKey: buildDedupKey({ tradeDate: dateKey, code: spec.code, ruleId: rule.id, level }),
      tradeDate: dateKey,
      code: stock.code,
      name: stock.name,
      ruleId: rule.id,
      ruleName: rule.name,
      level,
      levelLabel: level === 3 ? '强烈' : level === 2 ? '重要' : '关注',
      triggeredAt,
      minute: parseHHMM(spec.hhmm),
      price: eventPrice,
      changePct: spec.changePct,
      snapshot: {
        marketCap: stock.fundamentals.marketCap,
        dividendYield: stock.fundamentals.dividendYield,
        peTtm: stock.fundamentals.peTtm,
        volumeRatio: spec.volumeRatio || stock.quote.volumeRatio,
        amount: stock.quote.amount,
        turnoverRate: stock.quote.turnoverRate,
        limitUp1m: stock.limitStats.m1.up,
        limitDown1m: stock.limitStats.m1.down,
      },
      reasons,
      analysis,
      read: spec.read,
      simulated: false,
    };
    events.push(event);
    notifications.push({
      id: `ntf_${id}`,
      eventId: id,
      code: stock.code,
      name: stock.name,
      title: `${stock.name} 触发「${rule.name}」`,
      body: `现价 ${eventPrice.toFixed(2)} 元，涨幅 ${spec.changePct >= 0 ? '+' : ''}${spec.changePct.toFixed(2)}%，${level === 2 ? '重要级别' : '关注级别'}播报。`,
      level,
      createdAt: triggeredAt,
      read: spec.read,
    });

    stock.timeline.push({
      id: `tl_${id}`,
      at: triggeredAt,
      type: 'event',
      title: `触发「${rule.name}」`,
      text: `价格 ${eventPrice.toFixed(2)} 元，涨幅 ${spec.changePct.toFixed(2)}%，量比 ${(spec.volumeRatio || stock.quote.volumeRatio).toFixed(2)}。`,
      eventId: id,
    });
    if (analysis.status === 'ready') {
      stock.timeline.push({
        id: `tl_ai_${id}`,
        at: triggeredAt,
        type: 'ai',
        title: 'AI 解读',
        text: analysis.summary,
        eventId: id,
      });
    }
  };

  for (const spec of today) addOne(spec, tradeDate);
  for (const spec of yesterday) addOne(spec, yesterdayKey);

  events.sort((left, right) => right.triggeredAt.localeCompare(left.triggeredAt));
  notifications.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return { events, notifications };
}

/** Build the complete initial state. */
export function buildSeed(now = new Date()) {
  const tradeDate = dateKeyOf(now);
  const stocks = DEFS.map((def) => createStock(def, tradeDate, now));
  const stocksByCode = new Map(stocks.map((stock) => [stock.code, stock]));
  const poolRules = INITIAL_POOL_RULES.map((rule) => ({ ...rule, conditions: rule.conditions.map((c) => ({ ...c })) }));
  const monitorRules = INITIAL_MONITOR_RULES.map((rule) => ({ ...rule, conditions: rule.conditions.map((c) => ({ ...c })) }));
  const settings = { ...DEFAULT_SETTINGS };
  const { events, notifications } = seedEvents({}, tradeDate, stocksByCode, poolRules, monitorRules, settings, now);

  for (const stock of stocks) {
    stock.timeline = buildTimeline(stock, tradeDate);
  }
  for (const event of events) {
    const stock = stocksByCode.get(event.code);
    stock.timeline.push({
      id: `tl_seed_${event.id}`,
      at: event.triggeredAt,
      type: 'event',
      title: `触发「${event.ruleName}」`,
      text: `价格 ${event.price.toFixed(2)} 元，涨幅 ${event.changePct.toFixed(2)}%。`,
      eventId: event.id,
    });
    if (event.analysis.status === 'ready') {
      stock.timeline.push({
        id: `tl_seed_ai_${event.id}`,
        at: event.triggeredAt,
        type: 'ai',
        title: 'AI 解读',
        text: event.analysis.summary,
        eventId: event.id,
      });
    }
  }
  for (const stock of stocks) {
    stock.timeline.sort((left, right) => right.at.localeCompare(left.at));
    stock.timeline = stock.timeline.slice(0, 14);
  }

  refreshMonitoring(stocks, poolRules);

  return {
    version: 1,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    tradeDate,
    settings,
    poolRules,
    monitorRules,
    stocks,
    events,
    notifications,
    reviews: [],
    monitor: {
      enabled: settings.monitorEnabled,
      ticks: 0,
      lastTickAt: null,
      lastResult: null,
      lastError: null,
      demoStep: 0,
    },
  };
}

/** Searchable catalog used by the “add stock” flow. */
export function buildCatalog() {
  const map = new Map();
  for (const def of DEFS) {
    map.set(def.code, {
      code: def.code,
      name: def.name,
      industry: def.industry,
      board: def.board || 'main',
      price: def.price,
      changePct: def.changePct,
      marketCap: def.marketCap,
      dividendYield: def.dividendYield,
      peTtm: def.peTtm,
      pb: def.pb,
      roe: def.roe,
      inSeedPool: true,
    });
  }
  for (const def of EXTRA_CATALOG) {
    if (map.has(def.code)) continue;
    map.set(def.code, { ...def, inSeedPool: false });
  }
  return map;
}

/** Create a new manual stock from a catalog entry. */
export function createStockFromCatalog(entry, tradeDate, now = new Date()) {
  return createStock(
    {
      ...entry,
      origin: 'manual',
      tags: ['手动添加'],
      note: entry.note || '通过“添加股票”加入，默认进入监控池。',
    },
    tradeDate,
    now,
  );
}

/** Demo scenarios used by the “推演下一分钟” action. */
export const DEMO_SCENARIOS = [
  { code: '600887', changePct: 2.42, volumeRatio: 1.42, label: '乳制品温和放量' },
  { code: '601668', changePct: 2.28, volumeRatio: 1.36, label: '建筑央企异动' },
  { code: '600011', changePct: 2.19, volumeRatio: 1.28, label: '电力高股息修复' },
  { code: '000338', changePct: 2.66, volumeRatio: 1.72, label: '重卡量价共振' },
  { code: '000895', changePct: 2.08, volumeRatio: 1.22, label: '食品饮料补涨' },
  { code: '601766', changePct: 2.36, volumeRatio: 1.44, label: '轨交装备异动' },
  { code: '601186', changePct: 2.54, volumeRatio: 1.61, label: '低估值建筑放量' },
  { code: '002594', changePct: 2.73, volumeRatio: 1.58, label: '新能源车人工仓' },
  { code: '601225', changePct: 2.61, volumeRatio: 1.94, label: '煤炭再次放量（演示去重）' },
];
