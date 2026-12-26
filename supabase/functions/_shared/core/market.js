/**
 * A-share market clock and price-limit helpers.
 *
 * The plugin runs inside the Harness Host process, whose local timezone is not
 * guaranteed to be Asia/Shanghai, so every wall-clock decision is derived from
 * `Intl.DateTimeFormat` with an explicit time zone.
 *
 * The holiday table is a demo calendar. A production deployment should replace
 * `HOLIDAYS` with the exchange calendar returned by its data provider.
 */

export const SHANGHAI_TZ = 'Asia/Shanghai';

const OPEN_MINUTE = 9 * 60 + 30;
const MORNING_CLOSE = 11 * 60 + 30;
const AFTERNOON_OPEN = 13 * 60;
const CLOSE_MINUTE = 15 * 60;
const SESSION_MINUTES = 240;

const WEEKDAY_INDEX = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** 2025-2027 exchange holidays used by the demo calendar. */
export const HOLIDAYS = new Set([
  // 2025
  '2025-01-01',
  '2025-01-28', '2025-01-29', '2025-01-30', '2025-01-31', '2025-02-03', '2025-02-04',
  '2025-04-04',
  '2025-05-01', '2025-05-02', '2025-05-05',
  '2025-05-31', '2025-06-02',
  '2025-10-01', '2025-10-02', '2025-10-03', '2025-10-06', '2025-10-07', '2025-10-08',
  // 2026 (demo schedule)
  '2026-01-01', '2026-01-02',
  '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20',
  '2026-04-06',
  '2026-05-01', '2026-05-04', '2026-05-05',
  '2026-06-19',
  '2026-09-25',
  '2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07',
  // 2027
  '2027-01-01',
]);

const PARTS_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: SHANGHAI_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

/** Split one instant into Shanghai calendar fields. */
export function shanghaiParts(date = new Date()) {
  const parts = {};
  for (const part of PARTS_FORMATTER.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: WEEKDAY_INDEX[parts.weekday] || 0,
  };
}

/** `YYYY-MM-DD` in Shanghai. */
export function dateKeyOf(date = new Date()) {
  const p = shanghaiParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** `HH:mm` in Shanghai. */
export function timeKeyOf(date = new Date()) {
  const p = shanghaiParts(date);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** Minutes since Shanghai midnight. */
export function minuteOfDay(date = new Date()) {
  const p = shanghaiParts(date);
  return p.hour * 60 + p.minute;
}

/** Parse `HH:mm` into minutes, returning null for invalid input. */
export function parseHHMM(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hour, minute] = value.split(':').map(Number);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

/** Format minutes since midnight as `HH:mm`. */
export function formatHHMM(minutes) {
  const safe = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

/** Whether a date is a weekday exchange trading day. */
export function isTradingDay(date = new Date()) {
  const p = shanghaiParts(date);
  if (p.weekday < 1 || p.weekday > 5) return false;
  return !HOLIDAYS.has(dateKeyOf(date));
}

/** The previous trading date key, skipping weekends and demo holidays. */
export function previousTradingDateKey(date = new Date()) {
  for (let offset = 1; offset <= 15; offset += 1) {
    const candidate = new Date(date.getTime() - offset * 86_400_000);
    if (isTradingDay(candidate)) return dateKeyOf(candidate);
  }
  return dateKeyOf(date);
}

/** Minutes elapsed in the continuous trading session (0..240). */
export function tradingIndex(minute) {
  if (minute <= OPEN_MINUTE) return 0;
  if (minute <= MORNING_CLOSE) return Math.min(120, minute - OPEN_MINUTE);
  if (minute < AFTERNOON_OPEN) return 120;
  if (minute < CLOSE_MINUTE) return 120 + (minute - AFTERNOON_OPEN);
  return SESSION_MINUTES;
}

/** Total continuous-session minutes, used by the mock provider. */
export const SESSION_LENGTH = SESSION_MINUTES;

/**
 * Current market phase. `paused` means the monitor switch is off, while
 * `waiting` means the switch is on but the 14:00 window has not opened yet.
 */
export function marketPhase(now = new Date(), settings = {}) {
  if (!isTradingDay(now)) return 'holiday';
  const minute = minuteOfDay(now);
  const start = parseHHMM(settings.startTime || '14:00') ?? 840;
  const end = parseHHMM(settings.endTime || '15:00') ?? 900;
  const enabled = settings.enabled !== false;

  if (minute < OPEN_MINUTE) return 'preopen';
  if (minute < MORNING_CLOSE) return 'morning';
  if (minute < AFTERNOON_OPEN) return 'lunch';
  if (minute < start) return enabled ? 'waiting' : 'paused';
  if (minute < end) return enabled ? 'monitoring' : 'paused';
  return 'closed';
}

export const PHASE_LABELS = {
  holiday: '休市',
  preopen: '待开盘',
  morning: '交易中',
  lunch: '午间休市',
  waiting: '等待监控',
  paused: '监控已暂停',
  monitoring: '监控中',
  closed: '已收盘',
};

export function phaseLabel(phase) {
  return PHASE_LABELS[phase] || phase;
}

/** Whether the current instant is inside the configured monitoring window. */
export function inMonitorWindow(now = new Date(), settings = {}) {
  if (!isTradingDay(now)) return false;
  const minute = minuteOfDay(now);
  const start = parseHHMM(settings.startTime || '14:00') ?? 840;
  const end = parseHHMM(settings.endTime || '15:00') ?? 900;
  return minute >= start && minute < end;
}

/** Next monitor window opening as an ISO instant. */
export function nextMonitorStart(now = new Date(), settings = {}) {
  const start = parseHHMM(settings.startTime || '14:00') ?? 840;
  for (let offset = 0; offset <= 15; offset += 1) {
    const candidate = new Date(now.getTime() + offset * 86_400_000);
    if (!isTradingDay(candidate)) continue;
    const key = dateKeyOf(candidate);
    const at = new Date(`${key}T${formatHHMM(start)}:00+08:00`);
    if (at.getTime() > now.getTime()) return at.toISOString();
  }
  return null;
}

/** Price-limit ratio for a board and security name. */
export function limitRatioFor(board, name = '') {
  if (typeof name === 'string' && /^\*?ST/i.test(name.trim())) return 0.05;
  if (board === 'chinext' || board === 'star') return 0.2;
  if (board === 'bse') return 0.3;
  return 0.1;
}

/** Round to the exchange's two-decimal price grid. */
export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/** Upper and lower limit prices for one previous close. */
export function limitPrices(prevClose, board, name = '') {
  const ratio = limitRatioFor(board, name);
  return {
    ratio,
    up: round2(prevClose * (1 + ratio)),
    down: round2(prevClose * (1 - ratio)),
  };
}

/** Point-in-time check used by alerts and by limit validation. */
export function isLimitMove(price, prevClose, board, name = '') {
  const limits = limitPrices(prevClose, board, name);
  return price >= limits.up - 0.005 || price <= limits.down + 0.005;
}

/** Plain calendar display used by the UI. */
export function shanghaiDateLabel(date = new Date()) {
  const p = shanghaiParts(date);
  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][p.weekday % 7];
  return `${p.year}年${p.month}月${p.day}日 ${weekday}`;
}
