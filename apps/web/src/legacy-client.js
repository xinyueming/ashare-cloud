window.__ModuleLoader__.load({
  id: '@local/ashare-broadcast',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useMemo, useRef, useCallback } = React;

    const API_BASE = '/api';
    const API = {
      state: `${API_BASE}/state`,
      stock: `${API_BASE}/stock`,
      action: `${API_BASE}/action`,
      health: `${API_BASE}/health`,
    };

    const NAV_ITEMS = [
      { id: 'overview', label: '总览', icon: 'dashboard' },
      { id: 'pool', label: '股票池', icon: 'pool' },
      { id: 'rules', label: '筛选规则', icon: 'sliders' },
      { id: 'events', label: '播报记录', icon: 'bell' },
      { id: 'review', label: '复盘', icon: 'activity' },
      { id: 'settings', label: '系统设置', icon: 'settings' },
    ];

    const PAGE_META = {
      overview: { title: '总览', subtitle: '今日播报、监控规则与股票池一屏掌握' },
      pool: { title: '股票池', subtitle: '长期维护的 A 股观察池，人工排除优先级最高' },
      rules: { title: '筛选规则', subtitle: 'field / operator / value 可配置，程序判定、可重复、可审计' },
      events: { title: '播报记录', subtitle: '全部触发事件、已读状态与 AI 解读' },
      review: { title: '复盘', subtitle: '交易日 09:16 / 10:30 / 14:15 自动复盘上一交易日播报股票，也可随时手动触发' },
      settings: { title: '系统设置', subtitle: '监控时段、AI 策略、消息提醒与数据源' },
    };

    const PHASES = {
      holiday: '休市',
      preopen: '待开盘',
      morning: '交易中',
      lunch: '午间休市',
      waiting: '等待监控',
      paused: '监控已暂停',
      monitoring: '监控中',
      closed: '已收盘',
    };

    const AI_MODES = [
      { id: 'every', title: '每次触发都分析', desc: '事件最多，消耗也最高。适合盯盘强度高的交易日。' },
      { id: 'first_per_day', title: '每只股票每天首次触发分析', desc: '默认策略。同股票后续触发只播报事实，不重复调用模型。' },
      { id: 'important_only', title: '仅重要事件分析', desc: '只为“重要 / 强烈”级别的触发生成解读，关注级别仅播报。' },
    ];

    const STYLE = `.asb-root {
  --asb-blue: #2563eb;
  --asb-blue-strong: color-mix(in srgb, var(--asb-blue) 84%, #0b1f4d);
  --asb-blue-soft: color-mix(in srgb, var(--asb-blue) 10%, transparent);
  --asb-blue-softer: color-mix(in srgb, var(--asb-blue) 5%, transparent);
  --asb-bg: color-mix(in srgb, var(--asb-blue) 4%, var(--dsw-alias-bg-base, #f6f8fc));
  --asb-surface: var(--dsw-alias-bg-layer-1, #ffffff);
  --asb-surface-2: var(--dsw-alias-bg-layer-2, #f3f6fb);
  --asb-overlay: var(--dsw-alias-bg-overlay, #ffffff);
  --asb-line: var(--dsw-alias-border-l1, #e4e9f2);
  --asb-line-strong: var(--dsw-alias-border-l2, #cdd7e6);
  --asb-text: var(--dsw-alias-label-primary, #101828);
  --asb-muted: var(--dsw-alias-label-secondary, #667085);
  --asb-up: #e5484d;
  --asb-up-soft: color-mix(in srgb, #e5484d 10%, transparent);
  --asb-down: #16a34a;
  --asb-down-soft: color-mix(in srgb, #16a34a 10%, transparent);
  --asb-warn: var(--dsw-alias-state-warn-primary, #d97706);
  --asb-warn-soft: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 12%, transparent);
  --asb-danger: var(--dsw-alias-state-error-primary, #d92d20);
  --asb-danger-soft: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d92d20) 10%, transparent);
  --asb-success: var(--dsw-alias-state-success-primary, #079455);
  --asb-success-soft: color-mix(in srgb, var(--dsw-alias-state-success-primary, #079455) 10%, transparent);
  --asb-radius: 10px;
  --asb-shadow: 0 1px 2px color-mix(in srgb, #0f172a 5%, transparent), 0 1px 3px color-mix(in srgb, #0f172a 4%, transparent);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--asb-bg);
  color: var(--asb-text);
  font-family: var(--dsh-font-family-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.asb-root *, .asb-root *::before, .asb-root *::after { box-sizing: border-box; }
.asb-root button, .asb-root input, .asb-root select, .asb-root textarea { font-family: inherit; }
.asb-root svg { flex: 0 0 auto; }
.asb-root ::selection { background: var(--asb-blue-soft); }
.asb-root ::-webkit-scrollbar { width: 9px; height: 9px; }
.asb-root ::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--asb-muted) 22%, transparent); border-radius: 8px; border: 2px solid transparent; background-clip: content-box; }
.asb-root ::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--asb-muted) 38%, transparent); background-clip: content-box; }

.asb-shell { display: flex; height: 100%; min-height: 0; }
.asb-main { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; min-height: 0; }
.asb-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; }
.asb-page { width: 100%; max-width: 1340px; margin: 0 auto; padding: 20px 24px 44px; }
.asb-page-stack > * + * { margin-top: 16px; }
.asb-page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.asb-page-head-text { min-width: 0; }
.asb-page-title { margin: 0; font-size: 19px; line-height: 1.3; font-weight: 650; letter-spacing: -.01em; }
.asb-page-desc { margin: 4px 0 0; color: var(--asb-muted); font-size: 12px; line-height: 1.55; }
.asb-page-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.asb-page-hint { display: flex; align-items: flex-start; gap: 6px; padding: 9px 11px; border: 1px dashed var(--asb-line); border-radius: 8px; color: var(--asb-muted); font-size: 11.5px; line-height: 1.6; }
.asb-page-hint svg { margin-top: 1px; }
.asb-section-sub { margin: -4px 0 8px; color: var(--asb-muted); font-size: 11.5px; }

.asb-sidebar { display: flex; flex-direction: column; width: 188px; flex: 0 0 188px; min-height: 0; background: var(--asb-surface); border-right: 1px solid var(--asb-line); }
.asb-brand { display: flex; align-items: center; gap: 9px; padding: 18px 15px 14px; }
.asb-brand-mark { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; color: #fff; background: linear-gradient(135deg, #3b82f6, #1d4ed8); box-shadow: 0 3px 8px color-mix(in srgb, #1d4ed8 28%, transparent); }
.asb-brand-text { min-width: 0; }
.asb-brand-title { font-size: 13.5px; font-weight: 650; letter-spacing: -.01em; white-space: nowrap; }
.asb-brand-tagline { margin-top: 1px; color: var(--asb-muted); font-size: 9.5px; letter-spacing: .04em; white-space: nowrap; }
.asb-nav { display: flex; flex-direction: column; gap: 2px; padding: 2px 8px; }
.asb-nav-item { position: relative; display: flex; align-items: center; gap: 9px; width: 100%; height: 36px; padding: 0 10px; border: 0; border-radius: 8px; background: transparent; color: var(--asb-muted); font-size: 12.5px; text-align: left; cursor: pointer; transition: background .12s ease, color .12s ease; }
.asb-nav-item:hover { background: var(--asb-surface-2); color: var(--asb-text); }
.asb-nav-item.is-active { background: var(--asb-blue-soft); color: var(--asb-blue); font-weight: 600; }
.asb-nav-item.is-active::before { content: ""; position: absolute; left: -8px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: var(--asb-blue); }
.asb-nav-icon { display: grid; place-items: center; width: 18px; }
.asb-nav-label { flex: 1 1 auto; white-space: nowrap; }
.asb-nav-count { min-width: 18px; height: 17px; padding: 0 5px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums; }
.asb-nav-item.is-active .asb-nav-count { background: var(--asb-blue); color: #fff; }
.asb-side-status { margin: auto 10px 10px; padding: 11px 11px 10px; border: 1px solid var(--asb-line); border-radius: 10px; background: linear-gradient(180deg, var(--asb-blue-softer), transparent 70%), var(--asb-surface); }
.asb-side-status-head { display: flex; align-items: center; gap: 6px; color: var(--asb-muted); font-size: 11px; }
.asb-side-status-main { margin-top: 5px; font-size: 22px; font-weight: 650; letter-spacing: -.02em; }
.asb-side-status-main span { margin-left: 1px; color: var(--asb-muted); font-size: 10.5px; font-weight: 400; letter-spacing: 0; }
.asb-side-status-meta { margin-top: 3px; color: var(--asb-muted); font-size: 10px; }
.asb-side-status-link { display: inline-flex; align-items: center; gap: 2px; margin-top: 8px; padding: 0; border: 0; background: none; color: var(--asb-blue); font-size: 10.5px; cursor: pointer; }
.asb-side-foot { display: flex; align-items: center; justify-content: center; gap: 4px; padding: 0 10px 13px; color: var(--asb-muted); font-size: 9.5px; }
.asb-live-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--asb-muted); }
.asb-live-dot.is-live { background: var(--asb-success); box-shadow: 0 0 0 3px var(--asb-success-soft); animation: asb-pulse 2s ease-in-out infinite; }
@keyframes asb-pulse { 0%, 100% { box-shadow: 0 0 0 3px var(--asb-success-soft); } 50% { box-shadow: 0 0 0 5px transparent; } }

.asb-topbar { position: relative; z-index: 40; display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 60px; padding: 9px 22px; border-bottom: 1px solid var(--asb-line); background: color-mix(in srgb, var(--asb-surface) 94%, transparent); backdrop-filter: blur(8px); }
.asb-topbar-heading { min-width: 0; }
.asb-topbar-title { font-size: 14.5px; font-weight: 650; line-height: 1.3; }
.asb-topbar-sub { margin-top: 2px; color: var(--asb-muted); font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.asb-topbar-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.asb-market-pill { display: inline-flex; align-items: center; gap: 6px; height: 27px; padding: 0 9px; border: 1px solid var(--asb-line); border-radius: 999px; background: var(--asb-surface); color: var(--asb-muted); font-size: 10.5px; white-space: nowrap; }
.asb-market-pill.is-live { border-color: color-mix(in srgb, var(--asb-success) 26%, var(--asb-line)); color: var(--asb-success); }
.asb-market-pill.is-live .asb-live-dot { background: var(--asb-success); }
.asb-monitor-toggle { display: inline-flex; align-items: center; gap: 6px; padding-left: 2px; }
.asb-monitor-toggle-label { color: var(--asb-muted); font-size: 11px; }
.asb-bell-wrap { position: relative; }

.asb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 32px; padding: 0 12px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface); color: var(--asb-text); font-size: 12.5px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer; transition: background .12s ease, border-color .12s ease, opacity .12s ease; }
.asb-btn:hover:not(:disabled) { background: var(--asb-surface-2); border-color: var(--asb-line-strong); }
.asb-btn:disabled { opacity: .55; cursor: default; }
.asb-btn-sm { height: 28px; padding: 0 9px; font-size: 11.5px; border-radius: 7px; }
.asb-btn-primary { border-color: transparent; background: var(--asb-blue); color: #fff; }
.asb-btn-primary:hover:not(:disabled) { background: var(--asb-blue-strong); border-color: transparent; }
.asb-btn-danger { border-color: transparent; background: var(--asb-danger-soft); color: var(--asb-danger); }
.asb-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--asb-danger) 16%, transparent); border-color: transparent; }
.asb-btn-subtle { border-color: transparent; background: transparent; color: var(--asb-muted); }
.asb-btn-subtle:hover:not(:disabled) { background: var(--asb-surface-2); }
.asb-root .asb-btn-primary { color: #fff; }
.asb-root .asb-btn-danger { color: var(--asb-danger); }
.asb-root .asb-btn-subtle { color: var(--asb-muted); }
.asb-icon-btn { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; flex: 0 0 auto; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--asb-muted); cursor: pointer; }
.asb-icon-btn:hover:not(:disabled) { background: var(--asb-surface-2); color: var(--asb-text); }
.asb-icon-btn.is-danger:hover:not(:disabled) { background: var(--asb-danger-soft); color: var(--asb-danger); }
.asb-icon-btn:disabled { opacity: .4; cursor: default; }
.asb-icon-badge { position: absolute; top: 1px; right: 0; min-width: 14px; height: 14px; padding: 0 4px; border-radius: 8px; background: var(--asb-up); color: #fff; font-size: 9px; font-weight: 700; line-height: 14px; text-align: center; }
.asb-link-btn { display: inline-flex; align-items: center; gap: 2px; padding: 0; border: 0; background: transparent; color: var(--asb-blue); font-size: 11.5px; cursor: pointer; white-space: nowrap; }
.asb-link-btn:hover { text-decoration: underline; }

.asb-badge { display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 7px; border-radius: 5px; font-size: 10.5px; line-height: 1; font-weight: 500; white-space: nowrap; }
.asb-badge-dot { width: 4px; height: 4px; border-radius: 50%; background: currentColor; }
.asb-badge-blue { background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-badge-red { background: var(--asb-up-soft); color: var(--asb-up); }
.asb-badge-green { background: var(--asb-down-soft); color: var(--asb-down); }
.asb-badge-amber { background: var(--asb-warn-soft); color: var(--asb-warn); }
.asb-badge-violet { background: color-mix(in srgb, #7c3aed 10%, transparent); color: #7c3aed; }
.asb-badge-gray { background: var(--asb-surface-2); color: var(--asb-muted); }

.asb-switch { position: relative; width: 34px; height: 19px; flex: 0 0 auto; padding: 0; border: 0; border-radius: 999px; background: color-mix(in srgb, var(--asb-muted) 26%, transparent); cursor: pointer; transition: background .14s ease; }
.asb-switch.is-on { background: var(--asb-blue); }
.asb-switch:disabled { opacity: .5; cursor: default; }
.asb-switch-knob { position: absolute; top: 2px; left: 2px; width: 15px; height: 15px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(15, 23, 42, .2); transition: transform .14s ease; }
.asb-switch.is-on .asb-switch-knob { transform: translateX(15px); }

.asb-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.asb-field-label { color: var(--asb-muted); font-size: 11px; font-weight: 500; }
.asb-field-hint { color: var(--asb-muted); font-size: 10.5px; line-height: 1.5; }
.asb-input, .asb-select, .asb-textarea { width: 100%; min-width: 0; border: 1px solid var(--asb-line); border-radius: 7px; background: var(--asb-surface); color: var(--asb-text); font-size: 12.5px; outline: none; transition: border-color .12s ease, box-shadow .12s ease; }
.asb-input, .asb-select { height: 32px; padding: 0 9px; }
.asb-textarea { min-height: 78px; padding: 8px 9px; line-height: 1.55; resize: vertical; }
.asb-input:focus, .asb-select:focus, .asb-textarea:focus { border-color: var(--asb-blue); box-shadow: 0 0 0 3px var(--asb-blue-soft); }
.asb-input::placeholder, .asb-textarea::placeholder { color: var(--asb-muted); opacity: .7; }
.asb-select-sm { height: 29px; font-size: 11.5px; padding: 0 7px; }
.asb-inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.asb-inline .asb-input, .asb-inline .asb-select { width: auto; }

.asb-card { border: 1px solid var(--asb-line); border-radius: var(--asb-radius); background: var(--asb-surface); box-shadow: var(--asb-shadow); }
.asb-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.asb-kpi { display: flex; align-items: flex-start; gap: 11px; padding: 14px 15px; min-height: 90px; }
.asb-kpi-icon { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 auto; border-radius: 9px; }
.asb-kpi-icon.tone-blue { background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-kpi-icon.tone-red { background: var(--asb-up-soft); color: var(--asb-up); }
.asb-kpi-icon.tone-violet { background: color-mix(in srgb, #7c3aed 10%, transparent); color: #7c3aed; }
.asb-kpi-icon.tone-amber { background: var(--asb-warn-soft); color: var(--asb-warn); }
.asb-kpi-text { min-width: 0; }
.asb-kpi-label { color: var(--asb-muted); font-size: 11px; }
.asb-kpi-value { margin-top: 1px; font-size: 27px; line-height: 1.16; font-weight: 650; letter-spacing: -.025em; font-variant-numeric: tabular-nums; }
.asb-kpi-sub { margin-top: 3px; color: var(--asb-muted); font-size: 10.5px; line-height: 1.45; }

.asb-rules-strip { display: flex; align-items: center; gap: 12px; padding: 11px 14px; min-height: 62px; }
.asb-rules-icon { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 auto; border-radius: 9px; background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-rules-body { flex: 1 1 auto; min-width: 0; }
.asb-rules-title { display: flex; align-items: center; gap: 7px; font-size: 11.5px; font-weight: 600; }
.asb-rules-version { color: var(--asb-muted); font-size: 9.5px; font-weight: 400; }
.asb-rule-chips { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
.asb-chip { display: inline-flex; align-items: center; height: 21px; padding: 0 8px; border: 1px solid var(--asb-line); border-radius: 6px; background: var(--asb-surface-2); color: var(--asb-text); font-size: 10.5px; white-space: nowrap; }

.asb-section { min-width: 0; }
.asb-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 9px; }
.asb-section-title { display: flex; align-items: center; gap: 7px; font-size: 14px; font-weight: 650; letter-spacing: -.01em; }
.asb-count { display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 5px; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 10px; font-weight: 500; letter-spacing: 0; }
.asb-broadcast-row { display: flex; gap: 11px; overflow-x: auto; padding: 1px 1px 7px; scroll-snap-type: x proximity; }
.asb-broadcast-card { position: relative; flex: 0 0 318px; padding: 13px 14px 11px; border: 1px solid var(--asb-line); border-radius: 10px; background: var(--asb-surface); box-shadow: var(--asb-shadow); cursor: pointer; scroll-snap-align: start; transition: border-color .14s ease, box-shadow .14s ease, transform .14s ease; }
.asb-broadcast-card::before { content: ""; position: absolute; left: 0; top: 12px; bottom: 12px; width: 2px; border-radius: 2px; background: var(--asb-blue); opacity: .75; }
.asb-broadcast-card.is-important::before { background: var(--asb-warn); }
.asb-broadcast-card:hover { border-color: color-mix(in srgb, var(--asb-blue) 30%, var(--asb-line)); box-shadow: 0 5px 16px color-mix(in srgb, #0f172a 8%, transparent); transform: translateY(-1px); }
.asb-bc-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.asb-bc-title { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.asb-bc-name { font-size: 14.5px; font-weight: 650; }
.asb-bc-code { margin-left: 5px; color: var(--asb-muted); font-size: 10.5px; font-family: var(--dsh-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace); }
.asb-bc-head-right { display: flex; align-items: center; gap: 5px; flex: 0 0 auto; }
.asb-bc-time { color: var(--asb-muted); font-size: 10px; font-variant-numeric: tabular-nums; }
.asb-bc-price-row { display: flex; align-items: baseline; gap: 8px; margin-top: 7px; }
.asb-bc-price { font-size: 24px; line-height: 1.1; font-weight: 650; letter-spacing: -.025em; font-variant-numeric: tabular-nums; }
.asb-bc-change { display: inline-flex; align-items: center; height: 20px; padding: 0 6px; border-radius: 5px; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
.asb-bc-change.is-up { background: var(--asb-up-soft); color: var(--asb-up); }
.asb-bc-change.is-down { background: var(--asb-down-soft); color: var(--asb-down); }
.asb-bc-change.is-flat { background: var(--asb-surface-2); color: var(--asb-muted); }
.asb-bc-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; margin-top: 9px; padding: 8px 0; border-top: 1px dashed var(--asb-line); border-bottom: 1px dashed var(--asb-line); }
.asb-bc-metric { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.asb-metric-label { color: var(--asb-muted); font-size: 9.5px; white-space: nowrap; }
.asb-metric-value { font-size: 11.5px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.asb-bc-reasons { display: flex; flex-direction: column; gap: 3px; min-height: 54px; margin: 8px 0 5px; }
.asb-bc-reason { display: flex; align-items: center; gap: 4px; min-width: 0; color: var(--asb-muted); font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.asb-bc-reason svg { color: var(--asb-blue); }
.asb-bc-reason.is-muted { opacity: .8; }
.asb-bc-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 4px; }
.asb-ai-mini { display: inline-flex; align-items: center; gap: 4px; color: var(--asb-muted); font-size: 9.5px; }
.asb-ai-mini svg { color: #7c3aed; }

.asb-table-wrap { overflow-x: auto; border: 1px solid var(--asb-line); border-radius: 10px; background: var(--asb-surface); box-shadow: var(--asb-shadow); }
.asb-table { width: 100%; min-width: 850px; border-collapse: collapse; }
.asb-table th { position: sticky; top: 0; z-index: 1; padding: 8px 10px; border-bottom: 1px solid var(--asb-line); background: var(--asb-surface-2); color: var(--asb-muted); font-size: 10px; font-weight: 500; text-align: left; white-space: nowrap; }
.asb-table th.num, .asb-table td.num { text-align: right; font-variant-numeric: tabular-nums; }
.asb-table td { padding: 8px 10px; border-bottom: 1px solid var(--asb-line); font-size: 12px; vertical-align: middle; white-space: nowrap; }
.asb-table tbody tr:last-child td { border-bottom: 0; }
.asb-table tbody tr:hover td { background: color-mix(in srgb, var(--asb-blue) 3%, transparent); }
.asb-code { color: var(--asb-muted); font-size: 11.5px; font-family: var(--dsh-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace); }
.asb-name-cell { display: flex; align-items: center; gap: 5px; }
.asb-name-button { padding: 0; border: 0; background: none; color: var(--asb-text); font-size: 12.5px; font-weight: 600; cursor: pointer; }
.asb-name-button:hover { color: var(--asb-blue); }
.asb-origin-tag { display: inline-flex; align-items: center; height: 15px; padding: 0 4px; border-radius: 3px; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 8.5px; }
.asb-origin-tag.is-manual { background: color-mix(in srgb, #7c3aed 9%, transparent); color: #7c3aed; }
.asb-subline { margin-top: 1px; color: var(--asb-muted); font-size: 9.5px; max-width: 210px; overflow: hidden; text-overflow: ellipsis; }
.asb-row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 1px; }
.asb-table-empty { padding: 28px 12px; color: var(--asb-muted); font-size: 12px; text-align: center; }
.asb-table td .asb-badge { vertical-align: middle; }
.is-up { color: var(--asb-up); }
.is-down { color: var(--asb-down); }
.is-flat { color: var(--asb-muted); }

.asb-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.asb-search { position: relative; width: 250px; max-width: 100%; }
.asb-search .asb-input { padding-left: 30px; }
.asb-search-icon { position: absolute; left: 9px; top: 50%; transform: translateY(-50%); color: var(--asb-muted); pointer-events: none; }
.asb-filter-tabs { display: inline-flex; align-items: center; gap: 1px; padding: 2px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface-2); }
.asb-filter-tab { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; color: var(--asb-muted); font-size: 11px; cursor: pointer; white-space: nowrap; }
.asb-filter-tab:hover { color: var(--asb-text); }
.asb-filter-tab.is-active { background: var(--asb-surface); color: var(--asb-text); font-weight: 600; box-shadow: 0 1px 2px rgba(15, 23, 42, .06); }
.asb-filter-count { color: var(--asb-muted); font-size: 9.5px; font-variant-numeric: tabular-nums; }
.asb-filter-tab.is-active .asb-filter-count { color: var(--asb-blue); }
.asb-sort-select { margin-left: auto; width: auto; min-width: 104px; }
.asb-pool-summary { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; color: var(--asb-muted); font-size: 11px; }
.asb-pool-summary strong { color: var(--asb-text); font-weight: 650; font-variant-numeric: tabular-nums; }
.asb-pool-summary-note { margin-left: auto; font-size: 9.5px; opacity: .8; }

.asb-empty { padding: 34px 18px; border: 1px dashed var(--asb-line); border-radius: 10px; text-align: center; }
.asb-empty-icon { display: flex; justify-content: center; margin-bottom: 8px; color: var(--asb-muted); }
.asb-empty-title { font-size: 13px; font-weight: 600; }
.asb-empty-desc { margin: 4px auto 0; max-width: 380px; color: var(--asb-muted); font-size: 11.5px; line-height: 1.55; }
.asb-skeleton { height: 14px; border-radius: 5px; background: linear-gradient(90deg, var(--asb-surface-2), color-mix(in srgb, var(--asb-surface-2) 45%, var(--asb-surface)), var(--asb-surface-2)); background-size: 200% 100%; animation: asb-shimmer 1.4s ease infinite; }
@keyframes asb-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

.asb-connection-banner { display: flex; align-items: center; gap: 7px; padding: 7px 22px; border-bottom: 1px solid color-mix(in srgb, var(--asb-warn) 24%, var(--asb-line)); background: var(--asb-warn-soft); color: var(--asb-warn); font-size: 11px; }
.asb-connection-banner span { flex: 1 1 auto; }

.asb-boot { align-items: center; justify-content: center; min-height: 480px; }
.asb-boot-card { width: min(380px, 88vw); padding: 26px 24px; border: 1px solid var(--asb-line); border-radius: 12px; background: var(--asb-surface); box-shadow: 0 12px 32px color-mix(in srgb, #0f172a 8%, transparent); text-align: center; }
.asb-boot-mark { display: grid; place-items: center; width: 42px; height: 42px; margin: 0 auto 12px; border-radius: 11px; background: linear-gradient(135deg, #3b82f6, #1d4ed8); color: #fff; }
.asb-boot-mark.is-error { background: var(--asb-danger-soft); color: var(--asb-danger); }
.asb-boot-title { font-size: 14px; font-weight: 650; }
.asb-boot-desc { margin: 5px 0 14px; color: var(--asb-muted); font-size: 11.5px; line-height: 1.55; }

.asb-modal-backdrop { position: fixed; inset: 0; z-index: 90; display: flex; align-items: flex-start; justify-content: center; padding: 8vh 20px 40px; overflow-y: auto; background: rgba(15, 23, 42, .38); backdrop-filter: blur(2px); }
.asb-modal { width: 100%; max-width: 520px; border: 1px solid var(--asb-line); border-radius: 12px; background: var(--asb-overlay); box-shadow: 0 22px 60px rgba(15, 23, 42, .26); animation: asb-modal-in .16s ease-out; }
.asb-modal-wide { max-width: 720px; }
@keyframes asb-modal-in { from { opacity: 0; transform: translateY(-6px) scale(.99); } to { opacity: 1; transform: none; } }
.asb-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 16px 18px 0; }
.asb-modal-title { margin: 0; font-size: 15px; font-weight: 650; }
.asb-modal-desc { margin: 4px 0 0; color: var(--asb-muted); font-size: 11.5px; line-height: 1.55; }
.asb-modal-body { padding: 14px 18px 16px; }
.asb-modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 11px 18px; border-top: 1px solid var(--asb-line); background: color-mix(in srgb, var(--asb-surface-2) 45%, transparent); border-radius: 0 0 12px 12px; }
.asb-modal-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 18px; }

.asb-toasts { position: fixed; left: 50%; bottom: 26px; z-index: 120; display: flex; flex-direction: column; align-items: center; gap: 7px; transform: translateX(-50%); pointer-events: none; }
.asb-toast { display: flex; align-items: center; gap: 7px; max-width: min(520px, 88vw); padding: 8px 12px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-overlay); color: var(--asb-text); font-size: 12px; box-shadow: 0 10px 30px rgba(15, 23, 42, .18); animation: asb-toast-in .16s ease-out; }
.asb-toast.is-success { border-color: color-mix(in srgb, var(--asb-success) 26%, var(--asb-line)); }
.asb-toast.is-success svg { color: var(--asb-success); }
.asb-toast.is-error { border-color: color-mix(in srgb, var(--asb-danger) 28%, var(--asb-line)); }
.asb-toast.is-error svg { color: var(--asb-danger); }
.asb-toast.is-info svg { color: var(--asb-blue); }
@keyframes asb-toast-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: none; } }

.asb-popover { position: absolute; top: 38px; right: 0; z-index: 70; width: 330px; border: 1px solid var(--asb-line); border-radius: 10px; background: var(--asb-overlay); box-shadow: 0 16px 42px rgba(15, 23, 42, .2); overflow: hidden; animation: asb-modal-in .14s ease-out; }
.asb-popover-head { display: flex; align-items: center; justify-content: space-between; padding: 11px 12px 8px; border-bottom: 1px solid var(--asb-line); font-size: 12px; }
.asb-popover-list { max-height: 320px; overflow-y: auto; padding: 4px; }
.asb-popover-row { display: flex; align-items: flex-start; gap: 7px; width: 100%; padding: 7px 8px; border: 0; border-radius: 7px; background: transparent; color: var(--asb-text); text-align: left; cursor: pointer; }
.asb-popover-row:hover { background: var(--asb-surface-2); }
.asb-popover-row.is-unread { background: var(--asb-blue-softer); }
.asb-popover-level { width: 5px; height: 5px; flex: 0 0 auto; margin-top: 6px; border-radius: 50%; background: var(--asb-blue); }
.asb-popover-level.is-important { background: var(--asb-warn); }
.asb-popover-main { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.asb-popover-title { font-size: 11.5px; font-weight: 600; }
.asb-popover-text { color: var(--asb-muted); font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.asb-popover-time { color: var(--asb-muted); font-size: 9.5px; opacity: .8; }
.asb-popover-foot { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-top: 1px solid var(--asb-line); color: var(--asb-muted); font-size: 10px; }
.asb-popover-empty { padding: 24px 12px; color: var(--asb-muted); font-size: 11.5px; text-align: center; }

@media (max-width: 1180px) {
  .asb-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .asb-sidebar { width: 168px; flex-basis: 168px; }
  .asb-brand-title { font-size: 12.5px; }
}
@media (max-width: 980px) {
  .asb-sidebar { width: 62px; flex-basis: 62px; }
  .asb-brand { justify-content: center; padding: 14px 8px 10px; }
  .asb-brand-text, .asb-nav-label, .asb-nav-count, .asb-side-status-meta, .asb-side-status-main span, .asb-side-status-link, .asb-side-foot { display: none; }
  .asb-nav-item { justify-content: center; padding: 0; }
  .asb-nav-item.is-active::before { left: -8px; }
  .asb-side-status { margin: auto 7px 8px; padding: 9px 4px; text-align: center; }
  .asb-side-status-head { justify-content: center; font-size: 9.5px; }
  .asb-side-status-main { font-size: 16px; }
  .asb-topbar-sub { display: none; }
  .asb-page { padding: 16px 16px 36px; }
}
@media (prefers-reduced-motion: reduce) {
  .asb-root *, .asb-root *::before, .asb-root *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; }
}

.asb-engine-banner { display: flex; align-items: center; gap: 11px; padding: 12px 14px; border: 1px solid var(--asb-line); border-left: 3px solid var(--asb-blue); border-radius: 9px; background: linear-gradient(90deg, var(--asb-blue-softer), transparent 55%), var(--asb-surface); }
.asb-engine-icon { display: grid; place-items: center; width: 32px; height: 32px; flex: 0 0 auto; border-radius: 8px; background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-engine-body { flex: 1 1 auto; min-width: 0; }
.asb-engine-title { font-size: 12px; font-weight: 650; }
.asb-engine-desc { margin: 2px 0 0; color: var(--asb-muted); font-size: 10.5px; line-height: 1.55; }
.asb-rule-group { min-width: 0; }
.asb-rule-group-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.asb-rule-group-title { font-size: 14px; font-weight: 650; letter-spacing: -.01em; }
.asb-rule-group-desc { margin-top: 2px; color: var(--asb-muted); font-size: 10.5px; line-height: 1.5; }
.asb-rule-list { display: flex; flex-direction: column; gap: 9px; }
.asb-rule-card { padding: 12px 14px; border: 1px solid var(--asb-line); border-radius: 10px; background: var(--asb-surface); box-shadow: var(--asb-shadow); }
.asb-rule-head { display: flex; align-items: flex-start; gap: 9px; }
.asb-rule-icon { display: grid; place-items: center; width: 30px; height: 30px; flex: 0 0 auto; border-radius: 8px; }
.asb-rule-icon.is-pool { background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-rule-icon.is-monitor { background: var(--asb-warn-soft); color: var(--asb-warn); }
.asb-rule-main { flex: 1 1 auto; min-width: 0; }
.asb-rule-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.asb-rule-title { font-size: 13px; font-weight: 650; }
.asb-rule-meta { margin-top: 2px; color: var(--asb-muted); font-size: 10px; }
.asb-rule-meta-sep { margin: 0 4px; opacity: .5; }
.asb-rule-actions { display: flex; align-items: center; gap: 1px; flex: 0 0 auto; }
.asb-rule-conditions { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; padding-top: 9px; border-top: 1px dashed var(--asb-line); }
.asb-condition-item { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 7px; border: 1px solid var(--asb-line); border-radius: 6px; background: var(--asb-surface-2); font-size: 10.5px; }
.asb-condition-field { font-weight: 600; }
.asb-condition-op { color: var(--asb-blue); font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); }
.asb-condition-value { color: var(--asb-muted); }
.asb-rule-note { margin-top: 7px; color: var(--asb-muted); font-size: 10px; line-height: 1.55; }
.asb-rule-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 9px; padding-top: 7px; border-top: 1px dashed var(--asb-line); color: var(--asb-muted); font-size: 9.5px; }
.asb-rule-foot span { display: inline-flex; align-items: center; gap: 3px; }
.asb-rule-foot-stat { color: var(--asb-blue); }

.asb-toolbar-note { margin-left: auto; color: var(--asb-muted); font-size: 10.5px; }
.asb-event-list { display: flex; flex-direction: column; gap: 7px; }
.asb-event-row { position: relative; display: flex; align-items: center; gap: 12px; padding: 10px 13px; border: 1px solid var(--asb-line); border-radius: 10px; background: var(--asb-surface); box-shadow: var(--asb-shadow); cursor: pointer; transition: border-color .12s ease, background .12s ease; }
.asb-event-row:hover { border-color: color-mix(in srgb, var(--asb-blue) 28%, var(--asb-line)); background: color-mix(in srgb, var(--asb-blue) 2%, var(--asb-surface)); }
.asb-event-row.is-unread::before { content: ""; position: absolute; left: 0; top: 13px; bottom: 13px; width: 2px; border-radius: 2px; background: var(--asb-blue); }
.asb-event-time { flex: 0 0 48px; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; }
.asb-event-time strong { font-size: 12.5px; font-variant-numeric: tabular-nums; }
.asb-event-time span { color: var(--asb-muted); font-size: 9px; }
.asb-unread-dot { width: 5px; height: 5px; margin-top: 2px; border-radius: 50%; background: var(--asb-blue); }
.asb-event-main { flex: 1 1 auto; min-width: 0; }
.asb-event-top { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.asb-event-name { font-size: 12.5px; font-weight: 650; }
.asb-event-code { color: var(--asb-muted); font-size: 10px; font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); }
.asb-event-rule { color: var(--asb-muted); font-size: 10px; }
.asb-event-reasons { display: flex; flex-wrap: wrap; gap: 2px 10px; margin-top: 3px; color: var(--asb-muted); font-size: 9.5px; }
.asb-event-reasons span { display: inline-flex; align-items: center; gap: 3px; }
.asb-event-reasons svg { color: var(--asb-blue); }
.asb-event-ai { display: flex; align-items: center; gap: 6px; margin-top: 4px; min-width: 0; }
.asb-event-ai > span:last-child { color: var(--asb-muted); font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.asb-event-price { flex: 0 0 80px; display: flex; flex-direction: column; align-items: flex-end; gap: 1px; }
.asb-event-price strong { font-size: 14px; font-weight: 650; font-variant-numeric: tabular-nums; }
.asb-event-change { font-size: 10.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
.asb-event-chevron { color: var(--asb-muted); flex: 0 0 auto; }

.asb-review-date { min-width: 132px; }
.asb-review-banner { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 12px; border: 1px solid var(--asb-blue-line); border-radius: 9px; background: linear-gradient(90deg, var(--asb-blue-soft), var(--asb-surface)); color: var(--asb-text); text-align: left; cursor: pointer; }
.asb-review-banner:hover { border-color: var(--asb-blue); }
.asb-review-banner-icon { display: grid; place-items: center; width: 28px; height: 28px; flex: 0 0 28px; border-radius: 7px; background: var(--asb-blue); color: #fff; }
.asb-review-banner-text { display: flex; flex-direction: column; gap: 1px; flex: 1 1 auto; min-width: 0; }
.asb-review-banner-text strong { font-size: 11.5px; font-weight: 650; }
.asb-review-banner-text small { color: var(--asb-muted); font-size: 9.5px; }
.asb-review-banner-link { display: flex; align-items: center; gap: 2px; color: var(--asb-blue); font-size: 10px; font-weight: 600; }
.asb-feishu-status { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 9px; color: var(--asb-muted); font-size: 10px; }
.asb-feishu-last { margin-left: auto; font-size: 9px; }
.asb-feishu-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 10px; }
.asb-feishu-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.asb-check { display: flex; align-items: center; gap: 5px; margin-top: 6px; color: var(--asb-muted); font-size: 9.5px; cursor: pointer; }
.asb-check input { width: 12px; height: 12px; accent-color: var(--asb-blue); }
.asb-review-hero { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(230px, .65fr); gap: 14px; padding: 16px 18px; border: 1px solid var(--asb-line); border-radius: 11px; background: linear-gradient(135deg, var(--asb-surface), var(--asb-surface-2)); }
.asb-review-hero-main { min-width: 0; }
.asb-review-eyebrow { color: var(--asb-muted); font-size: 10px; letter-spacing: .02em; }
.asb-review-score { display: flex; align-items: baseline; gap: 4px; margin-top: 4px; color: var(--asb-text); }
.asb-review-score strong { font-size: 42px; font-weight: 680; line-height: 1; font-variant-numeric: tabular-nums; }
.asb-review-score span { font-size: 18px; font-weight: 600; }
.asb-review-score small { margin-left: 4px; color: var(--asb-muted); font-size: 10px; }
.asb-review-hero.tone-up .asb-review-score strong { color: var(--asb-up); }
.asb-review-hero.tone-down .asb-review-score strong { color: var(--asb-down); }
.asb-review-score-sub { margin-top: 5px; color: var(--asb-muted); font-size: 10.5px; }
.asb-review-bar { display: flex; height: 9px; margin-top: 13px; overflow: hidden; border-radius: 5px; background: var(--asb-surface-3); }
.asb-review-bar span { display: block; min-width: 0; height: 100%; transition: width .25s ease; }
.asb-review-bar .is-up, .asb-review-legend .is-up { background: var(--asb-up); }
.asb-review-bar .is-down, .asb-review-legend .is-down { background: var(--asb-down); }
.asb-review-bar .is-flat, .asb-review-legend .is-flat { background: #94a3b8; }
.asb-review-bar .is-missing, .asb-review-legend .is-missing { background: var(--asb-line-strong, #cbd5e1); }
.asb-review-legend { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 7px; color: var(--asb-muted); font-size: 9.5px; }
.asb-review-legend span::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 4px; border-radius: 50%; vertical-align: 1px; background: currentColor; }
.asb-review-legend .is-up { color: var(--asb-up); }
.asb-review-legend .is-down { color: var(--asb-down); }
.asb-review-legend .is-flat { color: #64748b; }
.asb-review-legend .is-missing { color: var(--asb-muted); }
.asb-review-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-content: center; padding-left: 14px; border-left: 1px solid var(--asb-line); }
.asb-review-meta > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.asb-review-meta span { color: var(--asb-muted); font-size: 9px; }
.asb-review-meta strong { color: var(--asb-text); font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asb-review-grid { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(250px, .75fr); gap: 12px; margin-top: 12px; align-items: start; }
.asb-review-table-card, .asb-review-history-card { min-width: 0; overflow: hidden; }
.asb-review-filters { display: flex; flex-wrap: wrap; gap: 4px; }
.asb-chip-btn { padding: 3px 7px; border: 1px solid var(--asb-line); border-radius: 999px; background: transparent; color: var(--asb-muted); font-size: 9px; cursor: pointer; }
.asb-chip-btn:hover { border-color: var(--asb-blue-line); color: var(--asb-blue); }
.asb-chip-btn.is-active { border-color: var(--asb-blue); background: var(--asb-blue-soft); color: var(--asb-blue); font-weight: 600; }
.asb-review-table { max-height: 420px; overflow-y: auto; }
.asb-review-row { display: grid; grid-template-columns: minmax(140px, 1.6fr) 56px 70px 70px 76px 62px; align-items: center; gap: 7px; width: 100%; padding: 7px 11px; border: 0; border-bottom: 1px solid var(--asb-line); background: transparent; color: var(--asb-text); font-size: 10.5px; text-align: left; cursor: pointer; }
.asb-review-row:hover { background: var(--asb-surface-2); }
.asb-review-row.is-head { position: sticky; top: 0; z-index: 1; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 9px; cursor: default; }
.asb-review-row .num { text-align: right; font-variant-numeric: tabular-nums; }
.asb-review-stock { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.asb-review-stock strong { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asb-review-stock small { color: var(--asb-muted); font-size: 9px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asb-review-status { justify-self: end; padding: 2px 6px; border-radius: 999px; font-size: 9px; }
.asb-review-status.is-up { background: var(--asb-up-soft); color: var(--asb-up); }
.asb-review-status.is-down { background: var(--asb-down-soft); color: var(--asb-down); }
.asb-review-status.is-flat { background: var(--asb-surface-3); color: var(--asb-muted); }
.asb-review-status.is-missing { background: var(--asb-surface-3); color: var(--asb-muted); }
.asb-review-history-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 8px 11px; border: 0; border-bottom: 1px solid var(--asb-line); background: transparent; color: var(--asb-text); text-align: left; cursor: pointer; }
.asb-review-history-row:hover { background: var(--asb-surface-2); }
.asb-review-history-row.is-active { background: var(--asb-blue-soft); }
.asb-review-history-date, .asb-review-history-stats { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.asb-review-history-date strong { font-size: 10.5px; font-weight: 600; }
.asb-review-history-date small, .asb-review-history-stats small { color: var(--asb-muted); font-size: 9px; }
.asb-review-history-stats { align-items: flex-end; }
.asb-review-history-stats strong { font-size: 12px; font-weight: 650; font-variant-numeric: tabular-nums; }
.asb-review-history-note { padding: 18px 12px; color: var(--asb-muted); font-size: 10px; line-height: 1.6; text-align: center; }
.asb-review-hero .is-up { color: var(--asb-up); }
.asb-review-hero .is-down { color: var(--asb-down); }
.asb-settings-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.asb-settings-card { padding: 14px 16px; min-width: 0; }
.asb-settings-card-wide { grid-column: 1 / -1; }
.asb-settings-head { margin-bottom: 5px; }
.asb-settings-title { font-size: 13.5px; font-weight: 650; }
.asb-settings-desc { margin-top: 2px; color: var(--asb-muted); font-size: 10.5px; line-height: 1.5; }
.asb-setting-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 8px 0; border-bottom: 1px solid var(--asb-line); }
.asb-setting-row:last-child { border-bottom: 0; }
.asb-setting-info { min-width: 0; }
.asb-setting-label { font-size: 12px; font-weight: 500; }
.asb-setting-hint { margin-top: 1px; color: var(--asb-muted); font-size: 9.5px; line-height: 1.45; }
.asb-setting-control { flex: 0 0 auto; display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.asb-setting-value { color: var(--asb-muted); font-size: 10.5px; }
.asb-setting-sep { color: var(--asb-muted); font-size: 10px; }
.asb-setting-statusline { display: flex; align-items: center; gap: 6px; margin-top: 7px; padding-top: 7px; border-top: 1px dashed var(--asb-line); color: var(--asb-muted); font-size: 9.5px; }
.asb-radio-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
.asb-radio-card { position: relative; display: flex; align-items: flex-start; gap: 8px; padding: 10px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface); color: var(--asb-text); text-align: left; cursor: pointer; }
.asb-radio-card:hover { border-color: var(--asb-line-strong); }
.asb-radio-card.is-active { border-color: var(--asb-blue); background: var(--asb-blue-softer); box-shadow: 0 0 0 1px var(--asb-blue) inset; }
.asb-radio-dot { width: 13px; height: 13px; flex: 0 0 auto; margin-top: 2px; border: 1.5px solid var(--asb-line-strong); border-radius: 50%; background: var(--asb-surface); }
.asb-radio-card.is-active .asb-radio-dot { border: 4px solid var(--asb-blue); }
.asb-radio-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.asb-radio-text strong { font-size: 11px; font-weight: 650; }
.asb-radio-text span { color: var(--asb-muted); font-size: 9.5px; line-height: 1.45; }
.asb-radio-card > .asb-badge { margin-left: auto; flex: 0 0 auto; }
.asb-ai-config { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 12px; padding-top: 11px; border-top: 1px dashed var(--asb-line); }
.asb-ai-config-left, .asb-ai-config-right { min-width: 0; }
.asb-key-status { display: flex; align-items: center; gap: 6px; margin-top: 8px; color: var(--asb-muted); font-size: 9.5px; line-height: 1.45; }
.asb-key-actions { margin-top: 8px; }
.asb-provider-head { display: flex; align-items: center; gap: 9px; margin-top: 4px; }
.asb-provider-mark { display: grid; place-items: center; width: 32px; height: 32px; flex: 0 0 auto; border-radius: 8px; background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-provider-mark.is-mock { background: var(--asb-warn-soft); color: var(--asb-warn); }
.asb-provider-info { flex: 1 1 auto; min-width: 0; }
.asb-provider-name { font-size: 12px; font-weight: 600; }
.asb-provider-sub { margin-top: 1px; color: var(--asb-muted); font-size: 9.5px; line-height: 1.45; }
.asb-provider-caps { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
.asb-provider-caps code { padding: 2px 5px; border-radius: 4px; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 9px; font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); }
.asb-provider-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.asb-provider-test { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 9px; padding: 8px 9px; border: 1px solid color-mix(in srgb, var(--asb-success) 22%, var(--asb-line)); border-radius: 7px; background: var(--asb-success-soft); color: var(--asb-muted); font-size: 9.5px; line-height: 1.5; }
.asb-provider-test.is-error { border-color: color-mix(in srgb, var(--asb-danger) 24%, var(--asb-line)); background: var(--asb-danger-soft); }
.asb-sync-loading { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; padding: 38px 18px; border: 1px dashed var(--asb-line); border-radius: 9px; color: var(--asb-muted); font-size: 11.5px; text-align: center; }
.asb-sync-loading svg { color: var(--asb-blue); }
.asb-sync-loading div { color: var(--asb-text); font-size: 13px; font-weight: 600; }
.asb-sync-loading span { font-size: 10.5px; }
.asb-sync-error { display: flex; align-items: flex-start; gap: 9px; padding: 13px; border: 1px solid color-mix(in srgb, var(--asb-danger) 24%, var(--asb-line)); border-radius: 9px; background: var(--asb-danger-soft); color: var(--asb-muted); font-size: 11px; line-height: 1.55; }
.asb-sync-error svg { color: var(--asb-danger); }
.asb-sync-error div { flex: 1 1 auto; }
.asb-sync-error strong { display: block; color: var(--asb-text); font-size: 12px; }
.asb-sync-error p { margin: 3px 0 0; }
.asb-sync-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.asb-sync-stat { display: flex; flex-direction: column; gap: 1px; padding: 9px 10px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface-2); }
.asb-sync-stat span { color: var(--asb-muted); font-size: 9.5px; }
.asb-sync-stat strong { font-size: 17px; font-weight: 650; font-variant-numeric: tabular-nums; }
.asb-sync-stat small { color: var(--asb-muted); font-size: 9px; }
.asb-sync-rules { display: flex; align-items: center; gap: 5px; margin-top: 10px; color: var(--asb-muted); font-size: 10px; line-height: 1.5; }
.asb-sync-warning { display: flex; align-items: flex-start; gap: 5px; margin-top: 7px; padding: 6px 8px; border-radius: 6px; background: var(--asb-warn-soft); color: var(--asb-warn); font-size: 9.5px; line-height: 1.5; }
.asb-sync-limit { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 11px; padding: 8px 9px; border: 1px solid var(--asb-line); border-radius: 7px; color: var(--asb-muted); font-size: 10px; }
.asb-sync-limit-note { flex: 1 1 280px; color: var(--asb-muted); }
.asb-sync-list { max-height: 265px; margin-top: 10px; overflow-y: auto; border: 1px solid var(--asb-line); border-radius: 8px; }
.asb-sync-row { display: grid; grid-template-columns: 1.4fr 1fr 88px 78px 65px 72px; align-items: center; gap: 8px; padding: 6px 9px; border-bottom: 1px solid var(--asb-line); font-size: 10.5px; }
.asb-sync-row:last-child { border-bottom: 0; }
.asb-sync-row.is-head { position: sticky; top: 0; z-index: 1; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 9px; }
.asb-sync-row .num { text-align: right; font-variant-numeric: tabular-nums; }
.asb-sync-name { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.asb-sync-name strong { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asb-sync-name small { color: var(--asb-muted); font-size: 9px; }
.asb-sync-industry { color: var(--asb-muted); font-size: 9.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asb-sync-empty { padding: 22px 12px; color: var(--asb-muted); font-size: 11px; text-align: center; }
.asb-sync-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-top: 9px; color: var(--asb-muted); font-size: 9px; }
.asb-provider-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 9px; padding-top: 8px; border-top: 1px dashed var(--asb-line); color: var(--asb-muted); font-size: 9px; }
.asb-disclaimer { display: flex; gap: 8px; padding: 10px 11px; border-radius: 8px; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 10px; line-height: 1.7; }
.asb-disclaimer p { margin: 0; }
.asb-settings-savebar { position: sticky; bottom: 8px; z-index: 5; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 13px; border: 1px solid var(--asb-line); border-radius: 10px; background: color-mix(in srgb, var(--asb-overlay) 92%, transparent); backdrop-filter: blur(8px); box-shadow: 0 8px 26px color-mix(in srgb, #0f172a 10%, transparent); }
.asb-settings-save-state { color: var(--asb-muted); font-size: 10.5px; }
.asb-settings-savebar.is-dirty .asb-settings-save-state { color: var(--asb-warn); font-weight: 600; }

.asb-drawer-backdrop { position: fixed; inset: 0; z-index: 80; display: flex; justify-content: flex-end; background: rgba(15, 23, 42, .34); backdrop-filter: blur(1px); }
.asb-drawer { display: flex; flex-direction: column; width: min(620px, 100vw); height: 100%; background: var(--asb-surface); border-left: 1px solid var(--asb-line); box-shadow: -18px 0 48px rgba(15, 23, 42, .22); animation: asb-drawer-in .18s ease-out; }
@keyframes asb-drawer-in { from { transform: translateX(18px); opacity: .6; } to { transform: none; opacity: 1; } }
.asb-drawer-head { position: relative; padding: 15px 18px 11px; border-bottom: 1px solid var(--asb-line); background: linear-gradient(180deg, var(--asb-blue-softer), transparent 80%); }
.asb-drawer-head-main { padding-right: 64px; }
.asb-drawer-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.asb-drawer-name { font-size: 18px; font-weight: 650; letter-spacing: -.02em; }
.asb-drawer-code { color: var(--asb-muted); font-size: 11px; font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); }
.asb-drawer-tags { display: flex; flex-wrap: wrap; gap: 4px; min-height: 20px; margin-top: 5px; }
.asb-drawer-head-actions { position: absolute; top: 11px; right: 9px; display: flex; gap: 1px; }
.asb-drawer-quote { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-top: 7px; }
.asb-drawer-price { font-size: 30px; line-height: 1.05; font-weight: 650; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.asb-drawer-change { display: inline-flex; align-items: center; height: 22px; padding: 0 7px; border-radius: 5px; font-size: 12px; font-weight: 650; font-variant-numeric: tabular-nums; }
.asb-drawer-change.is-up { background: var(--asb-up-soft); color: var(--asb-up); }
.asb-drawer-change.is-down { background: var(--asb-down-soft); color: var(--asb-down); }
.asb-drawer-change.is-flat { background: var(--asb-surface-2); color: var(--asb-muted); }
.asb-drawer-quote-meta { color: var(--asb-muted); font-size: 9.5px; }
.asb-drawer-quote-event { flex: 1 0 100%; padding: 4px 7px; border-radius: 5px; background: var(--asb-blue-soft); color: var(--asb-blue); font-size: 9.5px; }
.asb-drawer-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 0 18px 16px; }
.asb-drawer-section { padding: 13px 0; border-bottom: 1px solid var(--asb-line); }
.asb-drawer-section:last-child { border-bottom: 0; }
.asb-drawer-section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
.asb-drawer-section-title { font-size: 12.5px; font-weight: 650; }
.asb-detail-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px; overflow: hidden; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-line); }
.asb-detail-item { display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; background: var(--asb-surface); }
.asb-detail-label { color: var(--asb-muted); font-size: 9px; }
.asb-detail-value { font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; }
.asb-chart-wrap { padding: 4px 2px 0; overflow: hidden; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface); }
.asb-chart { display: block; width: 100%; height: auto; }
.asb-chart text { fill: var(--asb-muted); font-size: 8.5px; }
.asb-chart-empty { padding: 28px; color: var(--asb-muted); font-size: 10.5px; text-align: center; }
.asb-chart-legend { display: flex; gap: 8px; color: var(--asb-muted); font-size: 8.5px; }
.asb-chart-legend span { display: inline-flex; align-items: center; gap: 3px; }
.asb-chart-legend span::before { content: ""; width: 9px; height: 2px; border-radius: 1px; background: var(--asb-line-strong); }
.asb-chart-legend .is-line::before { background: var(--asb-up); }
.asb-chart-legend .is-avg::before { background: var(--asb-warn); }
.asb-chart-legend .is-prev::before { background: repeating-linear-gradient(90deg, var(--asb-muted) 0 2px, transparent 2px 4px); opacity: .8; }
.asb-limit-tabs { padding: 0; border: 0; background: transparent; }
.asb-limit-tabs .asb-filter-tab { height: 23px; font-size: 9.5px; }
.asb-limit-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.asb-limit-card { display: flex; align-items: baseline; gap: 4px; padding: 9px 11px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface-2); }
.asb-limit-card.is-up { border-color: color-mix(in srgb, var(--asb-up) 22%, var(--asb-line)); background: var(--asb-up-soft); }
.asb-limit-card.is-down { border-color: color-mix(in srgb, var(--asb-down) 22%, var(--asb-line)); background: var(--asb-down-soft); }
.asb-limit-label { flex: 1 1 auto; color: var(--asb-muted); font-size: 9.5px; }
.asb-limit-value { font-size: 20px; font-weight: 650; font-variant-numeric: tabular-nums; }
.asb-limit-unit { color: var(--asb-muted); font-size: 9px; }
.asb-limit-meta { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 10px; padding-top: 2px; color: var(--asb-muted); font-size: 9px; }
.asb-reason-list { display: flex; flex-direction: column; gap: 5px; }
.asb-reason-item { display: flex; align-items: center; gap: 7px; padding: 6px 8px; border: 1px solid var(--asb-line); border-radius: 7px; background: var(--asb-surface); }
.asb-reason-check { display: grid; place-items: center; width: 18px; height: 18px; flex: 0 0 auto; border-radius: 50%; background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-reason-body { display: flex; flex: 1 1 auto; flex-direction: column; gap: 1px; min-width: 0; }
.asb-reason-label { font-size: 10px; font-weight: 600; }
.asb-reason-cond { color: var(--asb-muted); font-size: 9px; }
.asb-reason-actual { flex: 0 0 auto; color: var(--asb-blue); font-size: 10.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
.asb-ai-panel { padding: 10px 11px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface-2); }
.asb-ai-summary { margin: 0; font-size: 11px; line-height: 1.7; }
.asb-ai-points { margin: 7px 0 0; padding-left: 15px; color: var(--asb-muted); font-size: 9.5px; line-height: 1.65; }
.asb-ai-points li { margin: 2px 0; }
.asb-ai-risk { display: flex; align-items: flex-start; gap: 5px; margin-top: 8px; padding: 6px 7px; border-radius: 6px; background: var(--asb-warn-soft); color: var(--asb-warn); font-size: 9.5px; line-height: 1.55; }
.asb-ai-meta { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; padding-top: 6px; border-top: 1px dashed var(--asb-line); color: var(--asb-muted); font-size: 8.5px; }
.asb-ai-meta .is-warn { color: var(--asb-warn); }
.asb-ai-pending, .asb-ai-skipped, .asb-ai-empty { display: flex; align-items: center; gap: 6px; padding: 9px 10px; border: 1px dashed var(--asb-line); border-radius: 8px; color: var(--asb-muted); font-size: 10px; line-height: 1.5; }
.asb-timeline { display: flex; flex-direction: column; padding-left: 1px; }
.asb-timeline-item { position: relative; display: flex; gap: 8px; padding-bottom: 10px; }
.asb-timeline-item:last-child { padding-bottom: 0; }
.asb-timeline-item::before { content: ""; position: absolute; left: 10px; top: 21px; bottom: -1px; width: 1px; background: var(--asb-line); }
.asb-timeline-item:last-child::before { display: none; }
.asb-timeline-dot { position: relative; z-index: 1; display: grid; place-items: center; width: 21px; height: 21px; flex: 0 0 auto; border-radius: 50%; background: var(--asb-surface-2); color: var(--asb-muted); }
.asb-timeline-dot.is-event { background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-timeline-dot.is-ai { background: color-mix(in srgb, #7c3aed 10%, transparent); color: #7c3aed; }
.asb-timeline-dot.is-price { background: var(--asb-up-soft); color: var(--asb-up); }
.asb-timeline-body { flex: 1 1 auto; min-width: 0; }
.asb-timeline-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.asb-timeline-title { font-size: 10px; font-weight: 600; }
.asb-timeline-time { color: var(--asb-muted); font-size: 8.5px; }
.asb-timeline-text { margin-top: 1px; color: var(--asb-muted); font-size: 9.5px; line-height: 1.55; }
.asb-drawer-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 18px; border-top: 1px solid var(--asb-line); background: var(--asb-surface); }
.asb-drawer-foot-note { color: var(--asb-muted); font-size: 8.5px; }
.asb-drawer-loading { display: flex; flex-direction: column; gap: 9px; padding-top: 12px; }
.asb-skeleton.is-wide { width: 100%; height: 15px; }
.asb-muted-text { color: var(--asb-muted); font-size: 10.5px; }

.asb-confirm { display: flex; align-items: flex-start; gap: 10px; padding: 2px 0; }
.asb-confirm-icon { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 auto; border-radius: 9px; background: var(--asb-warn-soft); color: var(--asb-warn); }
.asb-confirm-icon.is-danger { background: var(--asb-danger-soft); color: var(--asb-danger); }
.asb-confirm p { margin: 0; color: var(--asb-muted); font-size: 11.5px; line-height: 1.65; }
.asb-add-search { width: 100%; margin-bottom: 8px; }
.asb-catalog-list { display: flex; flex-direction: column; gap: 2px; max-height: 210px; overflow-y: auto; padding: 4px; border: 1px solid var(--asb-line); border-radius: 8px; }
.asb-catalog-item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border: 0; border-radius: 6px; background: transparent; color: var(--asb-text); text-align: left; cursor: pointer; }
.asb-catalog-item:hover:not(:disabled) { background: var(--asb-surface-2); }
.asb-catalog-item.is-selected { background: var(--asb-blue-soft); }
.asb-catalog-item:disabled { opacity: .55; cursor: default; }
.asb-catalog-main { display: flex; align-items: baseline; flex: 1 1 auto; flex-wrap: wrap; gap: 4px; min-width: 0; }
.asb-catalog-name { font-size: 11.5px; font-weight: 600; }
.asb-catalog-code { color: var(--asb-muted); font-size: 9px; font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); }
.asb-catalog-industry { color: var(--asb-muted); font-size: 9px; }
.asb-catalog-metrics { display: flex; flex: 0 0 auto; gap: 7px; color: var(--asb-muted); font-size: 9px; }
.asb-add-selected { margin-top: 10px; padding: 10px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface-2); }
.asb-add-selected-head { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
.asb-add-selected-name { font-size: 12.5px; font-weight: 650; }
.asb-add-selected-code { color: var(--asb-muted); font-size: 9.5px; font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); }
.asb-add-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.asb-file-row { display: flex; align-items: center; gap: 8px; margin-bottom: 7px; }
.asb-file-input { max-width: 240px; font-size: 10px; }
.asb-import-area { min-height: 132px; font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); font-size: 10.5px; }
.asb-import-result { display: flex; flex-direction: column; gap: 5px; margin-top: 9px; padding: 9px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface-2); font-size: 10px; line-height: 1.55; }
.asb-import-errors ul { margin: 4px 0 0; padding-left: 15px; color: var(--asb-danger); }
.asb-export-options { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
.asb-export-option { display: flex; gap: 9px; padding: 11px; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface); color: var(--asb-text); text-align: left; cursor: pointer; }
.asb-export-option:hover { border-color: var(--asb-blue); }
.asb-export-icon { display: grid; place-items: center; width: 32px; height: 32px; flex: 0 0 auto; border-radius: 8px; background: var(--asb-blue-soft); color: var(--asb-blue); }
.asb-export-option strong { display: block; font-size: 11.5px; }
.asb-export-option span span { display: block; margin-top: 1px; color: var(--asb-muted); font-size: 9px; }
.asb-hidden-anchor { display: none; }
.asb-field-gap { margin-top: 10px; }
.asb-rule-form { display: flex; flex-direction: column; gap: 11px; }
.asb-rule-form-row { display: grid; grid-template-columns: 1fr auto; align-items: end; gap: 12px; }
.asb-rule-form-row.is-three { grid-template-columns: 140px 1fr; }
.asb-rule-form-enabled { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; padding-bottom: 4px; }
.asb-rule-form-hint { display: flex; align-items: center; gap: 5px; padding: 7px 9px; border-radius: 6px; background: var(--asb-surface-2); color: var(--asb-muted); font-size: 10px; }
.asb-condition-editor-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 1px; }
.asb-condition-editor { display: flex; flex-direction: column; gap: 6px; }
.asb-condition-edit-row { display: grid; grid-template-columns: 1.25fr .8fr 1.25fr 30px; align-items: center; gap: 6px; padding: 6px; border: 1px solid var(--asb-line); border-radius: 7px; background: var(--asb-surface-2); }
.asb-condition-values { display: flex; align-items: center; gap: 5px; }
.asb-condition-values .asb-input { height: 29px; font-size: 10.5px; }
.asb-condition-unit { min-width: 18px; color: var(--asb-muted); font-size: 9px; }
.asb-form-error { display: flex; align-items: center; gap: 5px; padding: 7px 9px; border-radius: 6px; background: var(--asb-danger-soft); color: var(--asb-danger); font-size: 10px; }
.asb-code-block { margin: 0; padding: 12px; overflow: auto; border: 1px solid var(--asb-line); border-radius: 8px; background: var(--asb-surface-2); color: var(--asb-text); font-family: var(--dsh-font-family-mono, ui-monospace, Menlo, monospace); font-size: 10px; line-height: 1.65; white-space: pre; }
.asb-docs-list { margin: 10px 0 0; padding-left: 16px; color: var(--asb-muted); font-size: 10px; line-height: 1.75; }

@media (max-width: 1180px) {
  .asb-settings-grid { grid-template-columns: 1fr; }
  .asb-settings-card-wide { grid-column: auto; }
  .asb-radio-cards { grid-template-columns: 1fr; }
  .asb-ai-config { grid-template-columns: 1fr; }
  .asb-event-price { flex-basis: 68px; }
  .asb-rule-foot { flex-direction: column; align-items: flex-start; gap: 3px; }
  .asb-review-hero { grid-template-columns: 1fr; }
  .asb-review-meta { grid-template-columns: repeat(4, minmax(0, 1fr)); padding-left: 0; border-left: 0; border-top: 1px solid var(--asb-line); padding-top: 10px; }
  .asb-review-grid { grid-template-columns: 1fr; }
  .asb-feishu-grid { grid-template-columns: 1fr; }
}
@media (max-width: 760px) {
  .asb-page-head { flex-direction: column; align-items: flex-start; }
  .asb-page-actions { width: 100%; justify-content: flex-end; }
  .asb-review-meta { grid-template-columns: 1fr 1fr; }
  .asb-review-row { grid-template-columns: minmax(120px, 1.4fr) 52px 64px 66px 70px 58px; }
  .asb-drawer { width: 100vw; }
  .asb-detail-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .asb-condition-edit-row { grid-template-columns: 1fr 1fr; }
  .asb-condition-values { grid-column: 1 / -1; }
  .asb-add-fields, .asb-export-options { grid-template-columns: 1fr; }
  .asb-sort-select { margin-left: 0; }
}

.asb-root button:focus-visible,
.asb-root [role="button"]:focus-visible,
.asb-root a:focus-visible {
  outline: 2px solid var(--asb-blue);
  outline-offset: 2px;
}
.asb-root button:focus:not(:focus-visible) { outline: none; }
.asb-event-row:focus-visible,
.asb-broadcast-card:focus-visible { outline-offset: 1px; }
.asb-bc-reasons { min-height: 66px; }
.asb-setting-warn { display: flex; align-items: flex-start; gap: 5px; margin-top: 7px; padding: 6px 8px; border-radius: 6px; background: var(--asb-warn-soft); color: var(--asb-warn); font-size: 9.5px; line-height: 1.5; }`;

    const zh = {
      'panel.title': 'A股智能播报',
      'app.title': 'A股智能播报',
      'app.tagline': '规则先行 · AI 解读',
      'nav.overview': '总览',
      'nav.pool': '股票池',
      'nav.rules': '筛选规则',
      'nav.events': '播报记录',
      'nav.review': '复盘',
      'nav.settings': '系统设置',
      'common.viewAll': '查看全部',
      'common.detail': '查看详情',
      'common.close': '关闭',
    };
    const en = {
      'panel.title': 'A-Share Smart Broadcast',
      'app.title': 'A-Share Smart Broadcast',
      'app.tagline': 'Rules first · AI explains',
      'nav.overview': 'Overview',
      'nav.pool': 'Watch Pool',
      'nav.rules': 'Rules',
      'nav.events': 'Broadcasts',
      'nav.review': 'Review',
      'nav.settings': 'Settings',
      'common.viewAll': 'View all',
      'common.detail': 'Details',
      'common.close': 'Close',
    };
    let t = (key) => zh[key] || key;

    // ---------------------------------------------------------------- helpers

    function cx(...values) {
      return values.filter(Boolean).join(' ');
    }

    const FMT_0 = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
    const FMT_1 = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const FMT_2 = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const TIME_FMT = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    const DATE_FMT = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'short',
    });
    const DAY_KEY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' });
    const DATE_TIME_FMT = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });

    function fmt(value, digits = 2) {
      if (value == null || !Number.isFinite(Number(value))) return '—';
      if (digits === 0) return FMT_0.format(Number(value));
      if (digits === 1) return FMT_1.format(Number(value));
      return FMT_2.format(Number(value));
    }

    function fmtPrice(value) {
      return Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '—';
    }

    function fmtPct(value) {
      if (value == null || !Number.isFinite(Number(value))) return '—';
      const number = Number(value);
      return `${number > 0 ? '+' : ''}${number.toFixed(2)}%`;
    }

    function fmtCap(value) {
      return value == null ? '—' : `${fmt(value, 0)}亿`;
    }

    function fmtAmount(value) {
      return value == null ? '—' : `${fmt(value, 1)}亿`;
    }

    function toneOf(value) {
      if (!Number.isFinite(Number(value)) || Number(value) === 0) return 'flat';
      return Number(value) > 0 ? 'up' : 'down';
    }

    function timeOf(iso) {
      if (!iso) return '--:--';
      try {
        return TIME_FMT.format(new Date(iso));
      } catch {
        return '--:--';
      }
    }

    function dateOf(iso) {
      if (!iso) return '';
      try {
        return DATE_FMT.format(new Date(iso));
      } catch {
        return '';
      }
    }

    function dateTimeOf(iso) {
      if (!iso) return '—';
      try {
        return DATE_TIME_FMT.format(new Date(iso));
      } catch {
        return '—';
      }
    }

    function dayKey(iso) {
      try {
        return DAY_KEY_FMT.format(new Date(iso));
      } catch {
        return '';
      }
    }

    function clampText(value, length) {
      if (!value) return '';
      return value.length > length ? `${value.slice(0, length)}…` : value;
    }

    function statusOf(stock) {
      if (stock.deleted) return { id: 'deleted', label: '已删除', tone: 'gray' };
      if (stock.excluded) return { id: 'excluded', label: '人工排除', tone: 'amber' };
      if (stock.monitoring) return { id: 'monitoring', label: '监控中', tone: 'blue' };
      if (stock.origin === 'manual') return { id: 'manual', label: '人工添加', tone: 'violet' };
      return { id: 'auto', label: '自动筛选', tone: 'gray' };
    }

    function phaseLabel(phase) {
      return PHASES[phase] || phase;
    }

    function aiBadge(analysis) {
      const status = analysis?.status;
      if (!status || status === 'pending') return { label: 'AI 分析中', tone: 'blue' };
      if (status === 'skipped') return { label: 'AI 已跳过', tone: 'gray' };
      if (analysis.provider === 'deepseek') return { label: 'DeepSeek', tone: 'violet' };
      if (analysis.provider === 'local' || status === 'fallback') return { label: '本地摘要', tone: 'amber' };
      if (analysis.provider === 'mock') return { label: 'AI 摘要（演示）', tone: 'blue' };
      return { label: 'AI 摘要', tone: 'blue' };
    }

    function reasonText(reason) {
      if (!reason) return '';
      if (reason.field === 'time') return `${reason.label} ${reason.actualText}`;
      return `${reason.label} ${reason.actualText}`;
    }

    function broadcastReasonText(reason) {
      if (!reason) return '';
      if (reason.field === 'time') return `${reason.label} ${reason.actualText}`;
      return reason.text || reasonText(reason);
    }

    function joinClass(...values) {
      return values.filter(Boolean).join(' ');
    }

    // ---------------------------------------------------------------- network

    async function requestJson(url, options) {
      const response = await fetch(url, {
        credentials: 'same-origin',
        ...options,
        headers: { accept: 'application/json', ...(options?.headers || {}) },
      });
      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error(`服务返回了非 JSON 响应（HTTP ${response.status}）`);
      }
      if (!response.ok || payload.ok === false) {
        throw new Error(payload.error || `请求失败（HTTP ${response.status}）`);
      }
      return payload;
    }

    // A cloud adapter can be injected by the host page before the legacy
    // client boots. Local development falls back to the REST API.
    const cloudApi = () => (typeof window !== 'undefined' ? window.__ASHARE_CLOUD_API__ : null);
    const fetchState = () => {
      const adapter = cloudApi();
      return adapter?.fetchState ? adapter.fetchState() : requestJson(API.state);
    };
    const fetchStock = (code) => {
      const adapter = cloudApi();
      return adapter?.fetchStock
        ? adapter.fetchStock(code)
        : requestJson(`${API.stock}?code=${encodeURIComponent(code)}`);
    };
    const postAction = (type, payload = {}) => {
      const adapter = cloudApi();
      if (adapter?.postAction) return adapter.postAction(type, payload);
      return requestJson(API.action, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type, payload }),
      });
    };

    // ---------------------------------------------------------------- icons

    const ICONS = {
      dashboard: [
        ['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1.5 }],
        ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1.5 }],
        ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1.5 }],
        ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1.5 }],
      ],
      pool: [
        ['path', { d: 'M4 6h16M4 12h16M4 18h16' }],
        ['circle', { cx: 7.5, cy: 6, r: 1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 7.5, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 7.5, cy: 18, r: 1, fill: 'currentColor', stroke: 'none' }],
      ],
      sliders: [
        ['path', { d: 'M4 7h10M18 7h2M4 17h2M10 17h10' }],
        ['circle', { cx: 16, cy: 7, r: 2 }],
        ['circle', { cx: 8, cy: 17, r: 2 }],
      ],
      bell: [
        ['path', { d: 'M6 10a6 6 0 0 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z' }],
        ['path', { d: 'M10 20a2.2 2.2 0 0 0 4 0' }],
      ],
      settings: [
        ['circle', { cx: 12, cy: 12, r: 3 }],
        ['path', { d: 'M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z' }],
      ],
      search: [
        ['circle', { cx: 11, cy: 11, r: 6.5 }],
        ['path', { d: 'M16 16l4.5 4.5' }],
      ],
      plus: [['path', { d: 'M12 5v14M5 12h14' }]],
      upload: [
        ['path', { d: 'M12 16V4M7.5 8.5 12 4l4.5 4.5' }],
        ['path', { d: 'M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3' }],
      ],
      download: [
        ['path', { d: 'M12 4v12M7.5 11.5 12 16l4.5-4.5' }],
        ['path', { d: 'M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3' }],
      ],
      close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
      chevronDown: [['path', { d: 'm6 9 6 6 6-6' }]],
      chevronRight: [['path', { d: 'm9 6 6 6-6 6' }]],
      arrowRight: [['path', { d: 'M4 12h16M14 6l6 6-6 6' }]],
      arrowUpRight: [['path', { d: 'M7 17 17 7M8 7h9v9' }]],
      refresh: [
        ['path', { d: 'M20 12a8 8 0 1 1-2.3-5.6' }],
        ['path', { d: 'M20 4v5h-5' }],
      ],
      play: [['path', { d: 'M8 5.5v13l11-6.5-11-6.5Z' }]],
      pause: [
        ['rect', { x: 7, y: 5, width: 3.5, height: 14, rx: 1 }],
        ['rect', { x: 13.5, y: 5, width: 3.5, height: 14, rx: 1 }],
      ],
      check: [['path', { d: 'm4 12.5 5 5L20 6.5' }]],
      alert: [
        ['circle', { cx: 12, cy: 12, r: 9 }],
        ['path', { d: 'M12 7.5v5.5M12 16.6v.1' }],
      ],
      trash: [
        ['path', { d: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13' }],
        ['path', { d: 'M10 11v5M14 11v5' }],
      ],
      ban: [
        ['circle', { cx: 12, cy: 12, r: 8.5 }],
        ['path', { d: 'M6 6l12 12' }],
      ],
      rotate: [
        ['path', { d: 'M4 12a8 8 0 1 0 2.3-5.6' }],
        ['path', { d: 'M4 4v5h5' }],
      ],
      edit: [
        ['path', { d: 'M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z' }],
        ['path', { d: 'M13.5 6.5l3 3' }],
      ],
      sparkles: [
        ['path', { d: 'm12 3 1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3Z' }],
        ['path', { d: 'M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z' }],
      ],
      clock: [
        ['circle', { cx: 12, cy: 12, r: 8.5 }],
        ['path', { d: 'M12 7v5.2l3.2 2' }],
      ],
      activity: [['path', { d: 'M3 12h3.5l2.2-6 4.2 12 2.2-6H21' }]],
      database: [
        ['ellipse', { cx: 12, cy: 6, rx: 7.5, ry: 3 }],
        ['path', { d: 'M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6' }],
        ['path', { d: 'M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6' }],
      ],
      key: [
        ['circle', { cx: 8, cy: 8, r: 4 }],
        ['path', { d: 'm11 11 9 9M17 17l2-2M14.5 14.5l2-2' }],
      ],
      shield: [['path', { d: 'M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z' }]],
      external: [
        ['path', { d: 'M14 4h6v6M20 4l-9 9' }],
        ['path', { d: 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }],
      ],
      filter: [['path', { d: 'M4 5h16l-6.4 7.6V20l-3.2-1.8v-5.6L4 5Z' }]],
      info: [
        ['circle', { cx: 12, cy: 12, r: 8.5 }],
        ['path', { d: 'M12 11v5M12 8v.1' }],
      ],
      calendar: [
        ['rect', { x: 4, y: 5, width: 16, height: 15, rx: 2 }],
        ['path', { d: 'M8 3v4M16 3v4M4 10h16' }],
      ],
      zap: [['path', { d: 'M13 2 4 14h6l-1 8 9-12h-6l1-8Z' }]],
      trending: [
        ['path', { d: 'M3 17l6-6 4 4 7-8' }],
        ['path', { d: 'M15 7h5v5' }],
      ],
      radio: [
        ['circle', { cx: 12, cy: 12, r: 2.5 }],
        ['path', { d: 'M7.5 7.5a6.5 6.5 0 0 0 0 9M16.5 16.5a6.5 6.5 0 0 0 0-9' }],
        ['path', { d: 'M4.8 4.8a10 10 0 0 0 0 14.4M19.2 19.2a10 10 0 0 0 0-14.4' }],
      ],
      file: [
        ['path', { d: 'M6 3h8l4 4v14H6V3Z' }],
        ['path', { d: 'M14 3v5h5M9 13h6M9 17h6' }],
      ],
      cpu: [
        ['rect', { x: 7, y: 7, width: 10, height: 10, rx: 2 }],
        ['path', { d: 'M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4' }],
      ],
      more: [
        ['circle', { cx: 5, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 12, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 19, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }],
      ],
      eye: [
        ['path', { d: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z' }],
        ['circle', { cx: 12, cy: 12, r: 2.5 }],
      ],
      lock: [
        ['rect', { x: 5, y: 10, width: 14, height: 10, rx: 2 }],
        ['path', { d: 'M8 10V7a4 4 0 0 1 8 0v3' }],
      ],
      list: [['path', { d: 'M8 6h13M8 12h13M8 18h13M3.5 6h.1M3.5 12h.1M3.5 18h.1' }]],
    };

    function Icon(props) {
      const shapes = ICONS[props.name] || [];
      return h(
        'svg',
        {
          className: props.className,
          width: props.size || 16,
          height: props.size || 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: props.strokeWidth || 1.75,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
          style: { display: 'block', flex: '0 0 auto' },
        },
        shapes.map(([tag, attributes], index) => h(tag, { key: index, ...attributes })),
      );
    }

    // ---------------------------------------------------------------- primitives

    function Button(props) {
      const variant = props.variant || 'secondary';
      const size = props.size || 'md';
      return h(
        'button',
        {
          type: 'button',
          className: cx('asb-btn', `asb-btn-${variant}`, size === 'sm' && 'asb-btn-sm', props.className),
          onClick: props.onClick,
          disabled: props.disabled,
          title: props.title,
          'aria-label': props.title || undefined,
        },
        props.icon ? h(Icon, { name: props.icon, size: size === 'sm' ? 14 : 15 }) : null,
        props.children ? h('span', null, props.children) : null,
        props.iconRight ? h(Icon, { name: props.iconRight, size: 14 }) : null,
      );
    }

    function IconButton(props) {
      return h(
        'button',
        {
          type: 'button',
          className: cx('asb-icon-btn', props.className),
          onClick: props.onClick,
          disabled: props.disabled,
          title: props.title,
          'aria-label': props.title,
        },
        h(Icon, { name: props.icon, size: props.size || 16 }),
        props.badge ? h('span', { className: 'asb-icon-badge' }, props.badge > 99 ? '99+' : props.badge) : null,
      );
    }

    function Badge(props) {
      return h(
        'span',
        { className: cx('asb-badge', `asb-badge-${props.tone || 'gray'}`, props.className) },
        props.dot ? h('span', { className: 'asb-badge-dot' }) : null,
        props.children,
      );
    }

    function Switch(props) {
      return h(
        'button',
        {
          type: 'button',
          role: 'switch',
          'aria-checked': props.checked ? 'true' : 'false',
          'aria-label': props.label,
          className: cx('asb-switch', props.checked && 'is-on'),
          onClick: props.disabled ? undefined : props.onChange,
          disabled: props.disabled,
        },
        h('span', { className: 'asb-switch-knob' }),
      );
    }

    function Field(props) {
      return h(
        'label',
        { className: cx('asb-field', props.className) },
        props.label ? h('span', { className: 'asb-field-label' }, props.label) : null,
        props.children,
        props.hint ? h('span', { className: 'asb-field-hint' }, props.hint) : null,
      );
    }

    function PageHead(props) {
      return h(
        'div',
        { className: 'asb-page-head' },
        h(
          'div',
          { className: 'asb-page-head-text' },
          h('h1', { className: 'asb-page-title' }, props.title),
          props.desc ? h('p', { className: 'asb-page-desc' }, props.desc) : null,
        ),
        props.actions ? h('div', { className: 'asb-page-actions' }, props.actions) : null,
      );
    }

    function SectionHead(props) {
      return h(
        'div',
        { className: 'asb-section-head' },
        h(
          'div',
          { className: 'asb-section-title' },
          props.title,
          props.count != null ? h('span', { className: 'asb-count' }, props.count) : null,
          props.extra || null,
        ),
        props.onMore
          ? h(
              'button',
              { type: 'button', className: 'asb-link-btn', onClick: props.onMore },
              props.moreLabel || '查看全部',
              h(Icon, { name: 'chevronRight', size: 13 }),
            )
          : null,
      );
    }

    function Card(props) {
      return h('div', { className: cx('asb-card', props.className) }, props.children);
    }

    function EmptyState(props) {
      return h(
        'div',
        { className: cx('asb-empty', props.className) },
        props.icon ? h('div', { className: 'asb-empty-icon' }, h(Icon, { name: props.icon, size: 24 })) : null,
        h('div', { className: 'asb-empty-title' }, props.title),
        props.desc ? h('p', { className: 'asb-empty-desc' }, props.desc) : null,
        props.action || null,
      );
    }

    function Skeleton(props) {
      return h('div', { className: cx('asb-skeleton', props.className) });
    }

    function ToastHost(props) {
      return h(
        'div',
        { className: 'asb-toasts', 'aria-live': 'polite' },
        props.toasts.map((toast) => h(
          'div',
          { key: toast.id, className: cx('asb-toast', `is-${toast.tone || 'info'}`) },
          h(Icon, { name: toast.tone === 'error' ? 'alert' : toast.tone === 'success' ? 'check' : 'info', size: 15 }),
          h('span', null, toast.message),
        )),
      );
    }

    function Modal(props) {
      const panelRef = useRef(null);
      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') props.onClose();
        };
        document.addEventListener('keydown', onKey);
        const timer = setTimeout(() => {
          const panel = panelRef.current;
          const target = panel?.querySelector('input, select, textarea') || panel?.querySelector('button');
          if (target) target.focus();
        }, 30);
        return () => {
          document.removeEventListener('keydown', onKey);
          clearTimeout(timer);
        };
      }, [props.onClose]);
      return h(
        'div',
        {
          className: 'asb-modal-backdrop',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) props.onClose();
          },
        },
        h(
          'div',
          {
            className: cx('asb-modal', props.wide && 'asb-modal-wide'),
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': props.title,
            ref: panelRef,
          },
          h(
            'div',
            { className: 'asb-modal-head' },
            h(
              'div',
              null,
              h('h2', { className: 'asb-modal-title' }, props.title),
              props.desc ? h('p', { className: 'asb-modal-desc' }, props.desc) : null,
            ),
            h(IconButton, { icon: 'close', title: '关闭', onClick: props.onClose }),
          ),
          h('div', { className: 'asb-modal-body' }, props.children),
          props.footer ? h('div', { className: 'asb-modal-foot' }, props.footer) : null,
        ),
      );
    }

    // ---------------------------------------------------------------- app shell

    function useToasts() {
      const [toasts, setToasts] = useState([]);
      const sequence = useRef(0);
      const push = useCallback((message, tone = 'info') => {
        sequence.current += 1;
        const id = sequence.current;
        setToasts((current) => [...current, { id, message, tone }]);
        setTimeout(() => {
          setToasts((current) => current.filter((toast) => toast.id !== id));
        }, 4500);
      }, []);
      return { toasts, push };
    }

    function Sidebar(props) {
      const { view, active, onNavigate } = props;
      const unread = view.derived.unreadCount;
      const counts = {
        pool: view.derived.poolCount,
        events: unread || null,
      };
      return h(
        'aside',
        { className: 'asb-sidebar' },
        h(
          'div',
          { className: 'asb-brand' },
          h(
            'div',
            { className: 'asb-brand-mark' },
            h(Icon, { name: 'radio', size: 19 }),
          ),
          h(
            'div',
            { className: 'asb-brand-text' },
            h('div', { className: 'asb-brand-title' }, t('app.title')),
            h('div', { className: 'asb-brand-tagline' }, t('app.tagline')),
          ),
        ),
        h(
          'nav',
          { className: 'asb-nav', 'aria-label': '主导航' },
          NAV_ITEMS.map((item) => h(
            'button',
            {
              key: item.id,
              type: 'button',
              className: cx('asb-nav-item', active === item.id && 'is-active'),
              onClick: () => onNavigate(item.id),
              title: item.label,
            },
            h('span', { className: 'asb-nav-icon' }, h(Icon, { name: item.icon, size: 17 })),
            h('span', { className: 'asb-nav-label' }, item.label),
            counts[item.id] ? h('span', { className: 'asb-nav-count' }, counts[item.id]) : null,
          )),
        ),
        h(
          'div',
          { className: 'asb-side-status' },
          h(
            'div',
            { className: 'asb-side-status-head' },
            h('span', { className: cx('asb-live-dot', view.monitor.running && 'is-live') }),
            phaseLabel(view.monitor.phase),
          ),
          h(
            'div',
            { className: 'asb-side-status-main' },
            view.derived.monitoringCount,
            h('span', null, ' 只监控中'),
          ),
          h(
            'div',
            { className: 'asb-side-status-meta' },
            `${view.settings.startTime}–${view.settings.endTime} · 每 ${view.settings.intervalSeconds}s`,
          ),
          h(
            'button',
            { type: 'button', className: 'asb-side-status-link', onClick: () => onNavigate('rules') },
            '查看规则与调度',
            h(Icon, { name: 'chevronRight', size: 12 }),
          ),
        ),
        h(
          'div',
          { className: 'asb-side-foot' },
          h(Icon, { name: 'shield', size: 13 }),
          h('span', null, '规则判定 · AI 仅解读'),
        ),
      );
    }

    function NotificationsPopover(props) {
      const { notifications, onOpen, onMarkAll, onClose } = props;
      return h(
        'div',
        { className: 'asb-popover', role: 'dialog', 'aria-label': '消息提醒' },
        h(
          'div',
          { className: 'asb-popover-head' },
          h('strong', null, '消息提醒'),
          h(
            'button',
            { type: 'button', className: 'asb-link-btn', onClick: onMarkAll },
            '全部已读',
          ),
        ),
        h(
          'div',
          { className: 'asb-popover-list' },
          notifications.length === 0
            ? h('div', { className: 'asb-popover-empty' }, '暂无播报提醒')
            : notifications.slice(0, 7).map((notification) => h(
                'button',
                {
                  key: notification.id,
                  type: 'button',
                  className: cx('asb-popover-row', !notification.read && 'is-unread'),
                  onClick: () => onOpen(notification),
                },
                h('span', { className: cx('asb-popover-level', notification.level >= 2 ? 'is-important' : '') }),
                h(
                  'span',
                  { className: 'asb-popover-main' },
                  h('span', { className: 'asb-popover-title' }, notification.name),
                  h('span', { className: 'asb-popover-text' }, notification.title.replace(`${notification.name} `, '')),
                  h('span', { className: 'asb-popover-time' }, dateTimeOf(notification.createdAt)),
                ),
              )),
        ),
        h(
          'div',
          { className: 'asb-popover-foot' },
          h('span', null, `共 ${notifications.length} 条`),
          h('button', { type: 'button', className: 'asb-link-btn', onClick: onClose }, '收起'),
        ),
      );
    }

    function Topbar(props) {
      const { view, active, busy, onToggleMonitor, onDemo, onOpenStock, onMarkAllRead, onRefresh } = props;
      const [notificationsOpen, setNotificationsOpen] = useState(false);
      const wrapRef = useRef(null);
      useEffect(() => {
        if (!notificationsOpen) return undefined;
        const onDown = (event) => {
          if (wrapRef.current && !wrapRef.current.contains(event.target)) setNotificationsOpen(false);
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
      }, [notificationsOpen]);
      const meta = PAGE_META[active];
      return h(
        'header',
        { className: 'asb-topbar' },
        h(
          'div',
          { className: 'asb-topbar-heading' },
          h('div', { className: 'asb-topbar-title' }, meta.title),
          h(
            'div',
            { className: 'asb-topbar-sub' },
            `${dateOf(view.serverNow)} · ${phaseLabel(view.monitor.phase)} · ${view.provider.mode === 'mock' ? '模拟行情' : '实时行情'}`,
          ),
        ),
        h(
          'div',
          { className: 'asb-topbar-actions' },
          h(
            'div',
            { className: cx('asb-market-pill', view.monitor.running && 'is-live') },
            h('span', { className: 'asb-live-dot' }),
            h('span', null, `${view.monitor.timeLabel} ${phaseLabel(view.monitor.phase)}`),
          ),
          h(
            'div',
            { className: 'asb-monitor-toggle' },
            h('span', { className: 'asb-monitor-toggle-label' }, '监控'),
            h(Switch, {
              checked: Boolean(view.settings.monitorEnabled),
              onChange: onToggleMonitor,
              label: '启用实时监控',
            }),
          ),
          h(Button, {
            variant: 'secondary',
            size: 'sm',
            icon: busy ? 'clock' : 'play',
            onClick: onDemo,
            disabled: busy,
            title: '演示推演下一分钟',
          }, busy ? '推演中' : '推演'),
          h(
            'div',
            { className: 'asb-bell-wrap', ref: wrapRef },
            h(IconButton, {
              icon: 'bell',
              title: '消息提醒',
              badge: view.derived.unreadCount,
              onClick: () => setNotificationsOpen((open) => !open),
            }),
            notificationsOpen
              ? h(NotificationsPopover, {
                  notifications: view.notifications,
                  onOpen: (notification) => {
                    setNotificationsOpen(false);
                    onOpenStock(notification.code, notification.eventId);
                  },
                  onMarkAll: () => {
                    setNotificationsOpen(false);
                    onMarkAllRead();
                  },
                  onClose: () => setNotificationsOpen(false),
                })
              : null,
          ),
          h(IconButton, { icon: 'refresh', title: '刷新数据', onClick: onRefresh }),
        ),
      );
    }

    // ---------------------------------------------------------------- overview

    function KpiCard(props) {
      return h(
        'div',
        { className: 'asb-card asb-kpi' },
        h(
          'div',
          { className: cx('asb-kpi-icon', `tone-${props.tone || 'blue'}`) },
          h(Icon, { name: props.icon, size: 18 }),
        ),
        h(
          'div',
          { className: 'asb-kpi-text' },
          h('div', { className: 'asb-kpi-label' }, props.label),
          h('div', { className: 'asb-kpi-value' }, props.value),
          h('div', { className: 'asb-kpi-sub' }, props.sub),
        ),
      );
    }

    function RulesStrip(props) {
      return h(
        'div',
        { className: 'asb-card asb-rules-strip' },
        h(
          'div',
          { className: 'asb-rules-icon' },
          h(Icon, { name: 'sliders', size: 18 }),
        ),
        h(
          'div',
          { className: 'asb-rules-body' },
          h(
            'div',
            { className: 'asb-rules-title' },
            '当前规则',
            h('span', { className: 'asb-rules-version' }, '引擎 v1 · 程序判定'),
          ),
          h(
            'div',
            { className: 'asb-rule-chips' },
            props.chips.map((chip, index) => h('span', { key: `${chip}-${index}`, className: 'asb-chip' }, chip)),
          ),
        ),
        h(
          'button',
          { type: 'button', className: 'asb-link-btn', onClick: props.onOpen },
          '查看规则',
          h(Icon, { name: 'chevronRight', size: 13 }),
        ),
      );
    }

    function BroadcastCard(props) {
      const { event, onOpen } = props;
      const status = aiBadge(event.analysis);
      const reasons = (event.reasons || []).filter((reason) => reason.passed).slice(0, 4);
      return h(
        'div',
        {
          className: cx('asb-broadcast-card', event.level >= 2 && 'is-important'),
          role: 'button',
          tabIndex: 0,
          onClick: () => onOpen(event.code, event.id),
          onKeyDown: (keyEvent) => {
            if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
              keyEvent.preventDefault();
              onOpen(event.code, event.id);
            }
          },
        },
        h(
          'div',
          { className: 'asb-bc-head' },
          h(
            'div',
            { className: 'asb-bc-title' },
            h('span', { className: 'asb-bc-name' }, event.name),
            h('span', { className: 'asb-bc-code' }, event.code),
          ),
          h(
            'div',
            { className: 'asb-bc-head-right' },
            h(Badge, { tone: event.level >= 2 ? 'amber' : 'blue' }, event.levelLabel),
            h('span', { className: 'asb-bc-time' }, timeOf(event.triggeredAt)),
          ),
        ),
        h(
          'div',
          { className: 'asb-bc-price-row' },
          h('span', { className: cx('asb-bc-price', `is-${toneOf(event.changePct)}`) }, fmtPrice(event.price)),
          h('span', { className: cx('asb-bc-change', `is-${toneOf(event.changePct)}`) }, fmtPct(event.changePct)),
        ),
        h(
          'div',
          { className: 'asb-bc-metrics' },
          [
            ['市值', fmtCap(event.snapshot?.marketCap)],
            ['股息率', `${fmt(event.snapshot?.dividendYield)}%`],
            ['近1月涨停', `${event.snapshot?.limitUp1m ?? 0}次`],
            ['近1月跌停', `${event.snapshot?.limitDown1m ?? 0}次`],
          ].map(([label, value]) => h(
            'div',
            { key: label, className: 'asb-bc-metric' },
            h('span', { className: 'asb-metric-label' }, label),
            h('span', { className: 'asb-metric-value' }, value),
          )),
        ),
        h(
          'div',
          { className: 'asb-bc-reasons' },
          reasons.map((reason, index) => h(
            'div',
            { key: `${reason.field}-${index}`, className: 'asb-bc-reason', title: `${reasonText(reason)} · ${reason.text || ''}` },
            h(Icon, { name: 'check', size: 12 }),
            h('span', null, broadcastReasonText(reason)),
          )),
          reasons.length === 0 ? h('div', { className: 'asb-bc-reason is-muted' }, '触发原因已记录') : null,
        ),
        h(
          'div',
          { className: 'asb-bc-foot' },
          h(
            'span',
            { className: 'asb-ai-mini' },
            h(Icon, { name: 'sparkles', size: 12 }),
            status.label,
          ),
          h(
            'span',
            { className: 'asb-link-btn' },
            '查看详情',
            h(Icon, { name: 'chevronRight', size: 12 }),
          ),
        ),
      );
    }

    function BroadcastSection(props) {
      const { events, total, onOpenAll, onOpen } = props;
      const visible = events.slice(0, 8);
      return h(
        'section',
        { className: 'asb-section' },
        h(SectionHead, {
          title: '今日播报',
          count: `${total ?? events.length} 条`,
          onMore: onOpenAll,
        }),
        events.length === 0
          ? h(EmptyState, {
              icon: 'bell',
              title: '今日暂无播报',
              desc: '监控开启后，规则命中会在 14:00–15:00 自动生成播报。',
            })
          : h(
              'div',
              { className: 'asb-broadcast-row' },
              visible.map((event) => h(BroadcastCard, { key: event.id, event, onOpen })),
            ),
      );
    }

    function PoolTable(props) {
      const { stocks, onOpen, onAction, onRequestExclude, onRequestDelete } = props;
      return h(
        'div',
        { className: 'asb-table-wrap' },
        h(
          'table',
          { className: 'asb-table' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { style: { width: '82px' } }, '代码'),
              h('th', null, '名称'),
              h('th', { className: 'num' }, '市值'),
              h('th', { className: 'num' }, '股息率'),
              h('th', { className: 'num' }, '今日涨幅'),
              h('th', { className: 'num' }, '近1月涨停'),
              h('th', { className: 'num' }, '近1月跌停'),
              h('th', null, '状态'),
              h('th', { style: { width: '104px', textAlign: 'right' } }, '操作'),
            ),
          ),
          h(
            'tbody',
            null,
            stocks.length === 0
              ? h(
                  'tr',
                  null,
                  h(
                    'td',
                    { colSpan: 9 },
                    h('div', { className: 'asb-table-empty' }, '没有匹配的股票'),
                  ),
                )
              : stocks.map((stock) => {
                  const status = statusOf(stock);
                  return h(
                    'tr',
                    { key: stock.code },
                    h('td', null, h('span', { className: 'asb-code' }, stock.code)),
                    h(
                      'td',
                      null,
                      h(
                        'div',
                        { className: 'asb-name-cell' },
                        h('button', {
                          type: 'button',
                          className: 'asb-name-button',
                          onClick: () => onOpen(stock.code),
                          title: '查看股票详情',
                        }, stock.name),
                        h('span', { className: cx('asb-origin-tag', stock.origin === 'manual' && 'is-manual') }, stock.origin === 'manual' ? '人工' : '自动'),
                      ),
                      h('div', { className: 'asb-subline' }, `${stock.industry} · ${(stock.tags || []).slice(0, 2).join(' / ') || '无标签'}`),
                    ),
                    h('td', { className: 'num' }, fmtCap(stock.fundamentals?.marketCap)),
                    h('td', { className: 'num' }, `${fmt(stock.fundamentals?.dividendYield)}%`),
                    h('td', { className: cx('num', `is-${toneOf(stock.quote?.changePct)}`) }, fmtPct(stock.quote?.changePct)),
                    h('td', { className: 'num' }, `${stock.limitUp1m ?? 0}`),
                    h('td', { className: 'num' }, `${stock.limitDown1m ?? 0}`),
                    h('td', null, h(Badge, { tone: status.tone, dot: true }, status.label)),
                    h(
                      'td',
                      null,
                      h(
                        'div',
                        { className: 'asb-row-actions' },
                        h(IconButton, { icon: 'arrowUpRight', title: '查看详情', onClick: () => onOpen(stock.code) }),
                        stock.deleted
                          ? h(IconButton, {
                              icon: 'rotate',
                              title: '恢复股票',
                              onClick: () => { onAction('restore_stock', { code: stock.code }).catch(() => {}); },
                            })
                          : stock.excluded
                            ? h(IconButton, {
                                icon: 'rotate',
                                title: '取消排除',
                                onClick: () => { onAction('unexclude_stock', { code: stock.code }).catch(() => {}); },
                              })
                            : h(IconButton, {
                                icon: 'ban',
                                title: '加入排除名单',
                                onClick: () => onRequestExclude(stock),
                              }),
                        stock.deleted
                          ? null
                          : h(IconButton, {
                              icon: 'trash',
                              title: '删除股票',
                              className: 'is-danger',
                              onClick: () => onRequestDelete(stock),
                            }),
                      ),
                    ),
                  );
                }),
          ),
        ),
      );
    }

    function OverviewPage(props) {
      const { view, onNavigate, onOpenStock, onDemo, onAction, onReview, busy } = props;
      const autoCount = view.stocks.filter((stock) => stock.origin === 'auto' && !stock.excluded && !stock.deleted).length;
      const manualCount = view.stocks.filter((stock) => stock.origin === 'manual' && !stock.excluded && !stock.deleted).length;
      const todayEvents = view.events
        .filter((event) => event.tradeDate === view.tradeDate);
      const poolStocks = view.stocks
        .filter((stock) => !stock.deleted && !stock.excluded)
        .sort((left, right) => Number(right.monitoring) - Number(left.monitoring)
          || right.fundamentals.marketCap - left.fundamentals.marketCap)
        .slice(0, 8);

      return h(
        'div',
        { className: 'asb-page-stack' },
        h(
          'div',
          { className: 'asb-page-head' },
          h(
            'div',
            { className: 'asb-page-head-text' },
            h('h1', { className: 'asb-page-title' }, '今日监控总览'),
            h(
              'p',
              { className: 'asb-page-desc' },
              `${dateOf(view.serverNow)} · ${phaseLabel(view.monitor.phase)} · 最近更新 ${timeOf(view.updatedAt)}`,
            ),
          ),
          h(
            'div',
            { className: 'asb-page-actions' },
            h(Button, {
              variant: 'secondary', size: 'sm', icon: busy ? 'clock' : 'play', onClick: onDemo, disabled: busy,
            }, busy ? '推演中…' : '推演下一分钟'),
            h(Button, {
              variant: 'secondary', size: 'sm', icon: 'database', onClick: props.onSync,
            }, '全市场同步'),
            h(Button, {
              variant: 'secondary', size: 'sm', icon: 'activity', onClick: () => onReview?.(), disabled: busy,
            }, '手动复盘'),
            h(Button, {
              variant: 'primary', size: 'sm', icon: 'plus', onClick: () => props.onAddStock(),
            }, '添加股票'),
          ),
        ),
        h(
          'div',
          { className: 'asb-kpis' },
          h(KpiCard, {
            icon: 'pool', tone: 'blue', label: '股票池数量', value: view.derived.poolCount,
            sub: `监控 ${view.derived.monitoringCount} · 自动 ${autoCount} · 人工 ${manualCount}`,
          }),
          h(KpiCard, {
            icon: 'zap', tone: 'red', label: '今日命中', value: view.derived.todayHitCount,
            sub: `触发事件 ${view.derived.todayEventCount} · 重要 ${view.derived.highLevelToday}`,
          }),
          h(KpiCard, {
            icon: 'bell', tone: 'violet', label: '今日已播报', value: view.derived.todayBroadcastCount,
            sub: `未读 ${view.derived.unreadCount} · 已分析 ${view.derived.analyzedToday}`,
          }),
          h(KpiCard, {
            icon: 'ban', tone: 'amber', label: '排除股票', value: view.derived.excludedCount,
            sub: `已删除 ${view.derived.deletedCount} · 人工优先`,
          }),
        ),
        view.latestReview
          ? h(
              'button',
              {
                type: 'button',
                className: 'asb-review-banner',
                onClick: () => onNavigate('review'),
              },
              h('span', { className: 'asb-review-banner-icon' }, h(Icon, { name: 'activity', size: 16 })),
              h(
                'span',
                { className: 'asb-review-banner-text' },
                h('strong', null, `上一交易日复盘：${fmt(view.latestReview.advanceRatio, 1)}% 上涨`),
                h('small', null, `${view.latestReview.targetDate} · ${view.latestReview.upCount}/${view.latestReview.totalStocks} 只 · ${dateTimeOf(view.latestReview.performedAt)}`),
              ),
              h('span', { className: 'asb-review-banner-link' }, '查看复盘', h(Icon, { name: 'chevronRight', size: 13 })),
            )
          : null,
        h(RulesStrip, { chips: view.rules.chips, onOpen: () => onNavigate('rules') }),
        h(BroadcastSection, {
          events: todayEvents,
          total: todayEvents.length,
          onOpenAll: () => onNavigate('events'),
          onOpen: onOpenStock,
        }),
        h(
          'section',
          { className: 'asb-section' },
          h(SectionHead, {
            title: '股票池',
            count: `${view.derived.poolCount} 只`,
            onMore: () => onNavigate('pool'),
            moreLabel: '进入股票池',
          }),
          h(
            'div',
            { className: 'asb-section-sub' },
            '按监控状态与市值排序；人工排除与已删除不参与监控。',
          ),
          h(PoolTable, {
            stocks: poolStocks,
            onOpen: onOpenStock,
            onAction,
            onRequestExclude: props.onRequestExclude,
            onRequestDelete: props.onRequestDelete,
          }),
        ),
      );
    }

    function PoolPage(props) {
      const { view, onOpenStock, onAction, onAdd, onImport, onExport, onSync, onRequestExclude, onRequestDelete } = props;
      const [query, setQuery] = useState('');
      const [filter, setFilter] = useState('all');
      const [sort, setSort] = useState('default');
      const activeStocks = view.stocks.filter((stock) => !stock.deleted && !stock.excluded);

      const counts = {
        all: view.stocks.length,
        monitoring: view.stocks.filter((stock) => stock.monitoring).length,
        auto: view.stocks.filter((stock) => stock.origin === 'auto' && !stock.excluded && !stock.deleted).length,
        manual: view.stocks.filter((stock) => stock.origin === 'manual' && !stock.excluded && !stock.deleted).length,
        excluded: view.stocks.filter((stock) => stock.excluded && !stock.deleted).length,
        deleted: view.stocks.filter((stock) => stock.deleted).length,
      };

      const filtered = view.stocks.filter((stock) => {
        const keyword = query.trim().toLowerCase();
        const matchesQuery = !keyword
          || stock.code.includes(keyword)
          || stock.name.toLowerCase().includes(keyword)
          || stock.industry.toLowerCase().includes(keyword)
          || (stock.tags || []).some((tag) => tag.toLowerCase().includes(keyword));
        if (!matchesQuery) return false;
        switch (filter) {
          case 'monitoring': return stock.monitoring;
          case 'auto': return stock.origin === 'auto' && !stock.excluded && !stock.deleted;
          case 'manual': return stock.origin === 'manual' && !stock.excluded && !stock.deleted;
          case 'excluded': return stock.excluded && !stock.deleted;
          case 'deleted': return stock.deleted;
          default: return true;
        }
      }).sort((left, right) => {
        if (sort === 'cap') return right.fundamentals.marketCap - left.fundamentals.marketCap;
        if (sort === 'change') return (right.quote?.changePct || 0) - (left.quote?.changePct || 0);
        if (sort === 'dividend') return right.fundamentals.dividendYield - left.fundamentals.dividendYield;
        if (sort === 'code') return left.code.localeCompare(right.code);
        return Number(right.monitoring) - Number(left.monitoring)
          || right.fundamentals.marketCap - left.fundamentals.marketCap;
      });

      const filters = [
        ['all', '全部', counts.all],
        ['monitoring', '监控中', counts.monitoring],
        ['auto', '自动筛选', counts.auto],
        ['manual', '人工添加', counts.manual],
        ['excluded', '人工排除', counts.excluded],
        ['deleted', '已删除', counts.deleted],
      ];

      return h(
        'div',
        { className: 'asb-page-stack' },
        h(PageHead, {
          title: '股票池',
          desc: '长期维护的 A 股观察池。人工添加直接进入监控；人工排除优先级最高，任何自动规则都不能覆盖。',
          actions: h(
            'div',
            { className: 'asb-page-actions' },
            h(Button, { variant: 'primary', size: 'sm', icon: 'database', onClick: onSync }, '全市场同步'),
            h(Button, { variant: 'secondary', size: 'sm', icon: 'upload', onClick: onImport }, '导入'),
            h(Button, { variant: 'secondary', size: 'sm', icon: 'download', onClick: onExport }, '导出'),
            h(Button, { variant: 'secondary', size: 'sm', icon: 'plus', onClick: onAdd }, '添加股票'),
          ),
        }),
        h(
          'div',
          { className: 'asb-pool-summary' },
          h('span', null, h('strong', null, activeStocks.length), ' 只在池 · '),
          h('span', null, h('strong', null, view.derived.monitoringCount), ' 只监控中 · '),
          h('span', null, h('strong', null, counts.excluded), ' 只人工排除 · '),
          h('span', null, h('strong', null, counts.deleted), ' 只已删除'),
          h('span', { className: 'asb-pool-summary-note' }, '数据保存在本机 DSH Profile'),
        ),
        h(
          'div',
          { className: 'asb-toolbar' },
          h(
            'div',
            { className: 'asb-search' },
            h('span', { className: 'asb-search-icon' }, h(Icon, { name: 'search', size: 15 })),
            h('input', {
              className: 'asb-input',
              value: query,
              onChange: (event) => setQuery(event.target.value),
              placeholder: '搜索代码、名称、行业或标签',
              'aria-label': '搜索股票',
            }),
          ),
          h(
            'div',
            { className: 'asb-filter-tabs', role: 'tablist' },
            filters.map(([id, label, count]) => h(
              'button',
              {
                key: id,
                type: 'button',
                role: 'tab',
                'aria-selected': filter === id ? 'true' : 'false',
                className: cx('asb-filter-tab', filter === id && 'is-active'),
                onClick: () => setFilter(id),
              },
              label,
              h('span', { className: 'asb-filter-count' }, count),
            )),
          ),
          h(
            'select',
            {
              className: 'asb-select asb-select-sm asb-sort-select',
              value: sort,
              onChange: (event) => setSort(event.target.value),
              'aria-label': '排序方式',
            },
            h('option', { value: 'default' }, '默认排序'),
            h('option', { value: 'cap' }, '市值降序'),
            h('option', { value: 'change' }, '涨幅降序'),
            h('option', { value: 'dividend' }, '股息率降序'),
            h('option', { value: 'code' }, '代码升序'),
          ),
        ),
        h(PoolTable, {
          stocks: filtered,
          onOpen: onOpenStock,
          onAction,
          onRequestExclude,
          onRequestDelete,
        }),
        h(
          'div',
          { className: 'asb-page-hint' },
          h(Icon, { name: 'info', size: 13 }),
          h('span', null, '自动筛选股票当前不满足市值或股息率条件时，会保留在池内并暂停监控，便于长期跟踪；人工排除股票不会进入监控池。'),
        ),
      );
    }

    // ---------------------------------------------------------------- stubs (replaced below)

    function fieldMeta(view, fieldId) {
      return (view.fields || []).find((field) => field.id === fieldId)
        || { id: fieldId, label: fieldId, unit: '', digits: 2 };
    }

    function operatorMeta(view, operatorId) {
      return (view.operators || []).find((operator) => operator.id === operatorId)
        || { id: operatorId, label: operatorId };
    }

    function numberText(value, digits = 2) {
      if (value == null || !Number.isFinite(Number(value))) return '—';
      const fixed = Number(value).toFixed(digits);
      return fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
    }

    function conditionValueText(condition, view) {
      const field = fieldMeta(view, condition.field);
      const operator = operatorMeta(view, condition.operator);
      if (condition.operator === 'between') {
        return `${numberText(condition.value, field.digits)}～${numberText(condition.value2, field.digits)}${field.unit}`;
      }
      return `${operator.label} ${numberText(condition.value, field.digits)}${field.unit}`;
    }

    function RuleCard(props) {
      const { rule, kind, view, busy, onToggle, onEdit, onDelete } = props;
      const level = (view.levels || []).find((item) => Number(item.value) === Number(rule.level));
      return h(
        'div',
        { className: 'asb-rule-card' },
        h(
          'div',
          { className: 'asb-rule-head' },
          h(
            'div',
            { className: cx('asb-rule-icon', kind === 'pool' ? 'is-pool' : 'is-monitor') },
            h(Icon, { name: kind === 'pool' ? 'pool' : 'zap', size: 17 }),
          ),
          h(
            'div',
            { className: 'asb-rule-main' },
            h(
              'div',
              { className: 'asb-rule-title-row' },
              h('span', { className: 'asb-rule-title' }, rule.name),
              h(Badge, { tone: rule.enabled ? 'blue' : 'gray' }, rule.enabled ? '已启用' : '已停用'),
              kind === 'monitor'
                ? h(Badge, { tone: Number(rule.level) >= 2 ? 'amber' : 'gray' }, `${level?.label || '关注'}级别`)
                : null,
            ),
            h(
              'div',
              { className: 'asb-rule-meta' },
              kind === 'pool'
                ? `当前命中 ${rule.matchedCount ?? 0} 只`
                : `当前满足 ${rule.matchedNow ?? 0} 只`,
              h('span', { className: 'asb-rule-meta-sep' }, '·'),
              kind === 'monitor'
                ? `${rule.window?.start || view.settings.startTime}–${rule.window?.end || view.settings.endTime}`
                : '自动入池',
              h('span', { className: 'asb-rule-meta-sep' }, '·'),
              `更新于 ${dateTimeOf(rule.updatedAt)}`,
            ),
          ),
          h(
            'div',
            { className: 'asb-rule-actions' },
            h(Switch, {
              checked: Boolean(rule.enabled),
              onChange: () => onToggle(rule),
              disabled: busy,
              label: rule.enabled ? '停用规则' : '启用规则',
            }),
            h(IconButton, { icon: 'edit', title: '编辑规则', onClick: () => onEdit(rule) }),
            h(IconButton, { icon: 'trash', title: '删除规则', className: 'is-danger', onClick: () => onDelete(rule) }),
          ),
        ),
        h(
          'div',
          { className: 'asb-rule-conditions' },
          (rule.conditions || []).map((condition, index) => {
            const field = fieldMeta(view, condition.field);
            return h(
              'div',
              { key: `${condition.field}-${index}`, className: 'asb-condition-item' },
              h('span', { className: 'asb-condition-field' }, field.label),
              h('span', { className: 'asb-condition-op' }, operatorMeta(view, condition.operator).label),
              h('span', { className: 'asb-condition-value' }, conditionValueText(condition, view)),
            );
          }),
        ),
        rule.note ? h('div', { className: 'asb-rule-note' }, rule.note) : null,
        h(
          'div',
          { className: 'asb-rule-foot' },
          h(
            'span',
            null,
            h(Icon, { name: 'cpu', size: 11 }),
            kind === 'pool' ? ' 全部条件 AND · 多条规则 OR' : ' 命中后按 trade_date + code + rule + level 去重',
          ),
          h(
            'span',
            { className: 'asb-rule-foot-stat' },
            kind === 'pool' ? `自动监控 ${rule.matchedCount ?? 0} 只` : `最近判定满足 ${rule.matchedNow ?? 0} 只`,
          ),
        ),
      );
    }

    function RuleGroup(props) {
      const { kind, title, desc, rules, view, busyId, onNew, onToggle, onEdit, onDelete } = props;
      return h(
        'section',
        { className: 'asb-rule-group' },
        h(
          'div',
          { className: 'asb-rule-group-head' },
          h(
            'div',
            null,
            h('div', { className: 'asb-rule-group-title' }, title),
            h('div', { className: 'asb-rule-group-desc' }, desc),
          ),
          h(Button, { variant: 'secondary', size: 'sm', icon: 'plus', onClick: onNew }, '新建规则'),
        ),
        rules.length === 0
          ? h(EmptyState, { icon: 'sliders', title: '还没有规则', desc: '新建一条 field / operator / value 规则后，监控会自动生效。' })
          : h(
              'div',
              { className: 'asb-rule-list' },
              rules.map((rule) => h(RuleCard, {
                key: rule.id,
                rule,
                kind,
                view,
                busy: busyId === rule.id,
                onToggle,
                onEdit,
                onDelete,
              })),
            ),
      );
    }

    function RulesPage(props) {
      const { view, onAction, onNewRule, onEditRule, onRequestDeleteRule } = props;
      const [busyId, setBusyId] = useState(null);
      const toggle = useCallback(async (kind, rule) => {
        setBusyId(rule.id);
        try {
          await onAction('toggle_rule', { kind, id: rule.id, enabled: !rule.enabled });
        } catch {
          // act already reported the failure.
        } finally {
          setBusyId(null);
        }
      }, [onAction]);
      return h(
        'div',
        { className: 'asb-page-stack' },
        h(PageHead, {
          title: '筛选规则',
          desc: '股票池规则决定“谁进入监控”，实时监控规则决定“什么时候播报”。两者分开保存，均使用确定性规则引擎。',
          actions: h(
            'div',
            { className: 'asb-page-actions' },
            h(Button, { variant: 'secondary', size: 'sm', icon: 'plus', onClick: () => onNewRule('pool') }, '新建股票池规则'),
            h(Button, { variant: 'primary', size: 'sm', icon: 'plus', onClick: () => onNewRule('monitor') }, '新建监控规则'),
          ),
        }),
        h(
          'div',
          { className: 'asb-engine-banner' },
          h('div', { className: 'asb-engine-icon' }, h(Icon, { name: 'cpu', size: 18 })),
          h(
            'div',
            { className: 'asb-engine-body' },
            h('div', { className: 'asb-engine-title' }, 'Rule Engine v1 · 程序判定，可重复、可审计'),
            h('p', { className: 'asb-engine-desc' }, '每个条件按 field / operator / value 求值，规则内 AND、规则间 OR；人工排除优先级最高。AI 只读取引擎的判定结果做解释，绝不参与数值条件判断。'),
          ),
          h(Badge, { tone: 'violet' }, 'AI 仅解读'),
        ),
        h(RuleGroup, {
          kind: 'pool',
          title: '股票池筛选规则',
          desc: '满足任一启用规则的自动股票进入监控池；人工添加不受限制，人工排除始终覆盖自动结果。',
          rules: view.poolRules,
          view,
          busyId,
          onNew: () => onNewRule('pool'),
          onToggle: (rule) => void toggle('pool', rule),
          onEdit: (rule) => onEditRule('pool', rule),
          onDelete: (rule) => onRequestDeleteRule('pool', rule),
        }),
        h(RuleGroup, {
          kind: 'monitor',
          title: '实时监控规则',
          desc: '仅对监控池中的股票求值，默认 14:00–15:00 每 60 秒一轮；同一股票 + 同一规则 + 同一触发级别每日只播报一次。',
          rules: view.monitorRules,
          view,
          busyId,
          onNew: () => onNewRule('monitor'),
          onToggle: (rule) => void toggle('monitor', rule),
          onEdit: (rule) => onEditRule('monitor', rule),
          onDelete: (rule) => onRequestDeleteRule('monitor', rule),
        }),
      );
    }


    function EventRow(props) {
      const { event, onOpen } = props;
      const analysis = event.analysis || {};
      const ai = aiBadge(analysis);
      const summary = analysis.status === 'ready' || analysis.status === 'fallback'
        ? analysis.summary
        : analysis.status === 'skipped'
          ? analysis.reason
          : 'AI 正在生成摘要，播报事实已可用。';
      const reasons = (event.reasons || []).filter((reason) => reason.passed).slice(0, 3);
      return h(
        'div',
        {
          className: cx('asb-event-row', !event.read && 'is-unread'),
          role: 'button',
          tabIndex: 0,
          onClick: () => onOpen(event.code, event.id),
          onKeyDown: (keyEvent) => {
            if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
              keyEvent.preventDefault();
              onOpen(event.code, event.id);
            }
          },
        },
        h(
          'div',
          { className: 'asb-event-time' },
          h('strong', null, timeOf(event.triggeredAt)),
          h('span', null, dayKey(event.triggeredAt) === dayKey(new Date().toISOString()) ? '今天' : event.tradeDate.slice(5)),
          !event.read ? h('i', { className: 'asb-unread-dot', title: '未读' }) : null,
        ),
        h(
          'div',
          { className: 'asb-event-main' },
          h(
            'div',
            { className: 'asb-event-top' },
            h('span', { className: 'asb-event-name' }, event.name),
            h('span', { className: 'asb-event-code' }, event.code),
            h(Badge, { tone: event.level >= 2 ? 'amber' : 'blue' }, event.levelLabel),
            event.simulated ? h(Badge, { tone: 'gray' }, '演示') : null,
            h('span', { className: 'asb-event-rule' }, event.ruleName),
          ),
          h(
            'div',
            { className: 'asb-event-reasons' },
            reasons.map((reason, index) => h(
              'span',
              { key: `${reason.field}-${index}` },
              h(Icon, { name: 'check', size: 10 }),
              reasonText(reason),
            )),
          ),
          h(
            'div',
            { className: 'asb-event-ai' },
            h(Badge, { tone: ai.tone }, ai.label),
            h('span', { title: summary }, summary),
          ),
        ),
        h(
          'div',
          { className: 'asb-event-price' },
          h('strong', { className: `is-${toneOf(event.changePct)}` }, fmtPrice(event.price)),
          h('span', { className: cx('asb-event-change', `is-${toneOf(event.changePct)}`) }, fmtPct(event.changePct)),
        ),
        h('span', { className: 'asb-event-chevron' }, h(Icon, { name: 'chevronRight', size: 15 })),
      );
    }

    function EventsPage(props) {
      const { view, onOpenStock, onMarkAllRead } = props;
      const [status, setStatus] = useState('all');
      const [dateRange, setDateRange] = useState('today');
      const [query, setQuery] = useState('');
      const todayKey = dayKey(view.serverNow);
      const yesterdayKey = dayKey(new Date(new Date(view.serverNow).getTime() - 86_400_000));

      const dateFiltered = view.events.filter((event) => {
        if (dateRange === 'today') return event.tradeDate === todayKey;
        if (dateRange === 'yesterday') return event.tradeDate === yesterdayKey;
        return true;
      });
      const counts = {
        all: dateFiltered.length,
        unread: dateFiltered.filter((event) => !event.read).length,
        important: dateFiltered.filter((event) => event.level >= 2).length,
      };
      const filtered = dateFiltered.filter((event) => {
        const keyword = query.trim().toLowerCase();
        if (keyword && !`${event.code} ${event.name} ${event.ruleName}`.toLowerCase().includes(keyword)) return false;
        if (status === 'unread') return !event.read;
        if (status === 'important') return event.level >= 2;
        return true;
      });

      return h(
        'div',
        { className: 'asb-page-stack' },
        h(PageHead, {
          title: '播报记录',
          desc: '所有触发事件按时间倒序排列；打开卡片即标记已读，AI 解读由后台异步补充，失败时自动降级为本地摘要。',
          actions: h(
            'div',
            { className: 'asb-page-actions' },
            h(Button, {
              variant: 'secondary',
              size: 'sm',
              icon: 'check',
              onClick: onMarkAllRead,
              disabled: view.derived.unreadCount === 0,
            }, '全部已读'),
          ),
        }),
        h(
          'div',
          { className: 'asb-toolbar' },
          h(
            'div',
            { className: 'asb-search' },
            h('span', { className: 'asb-search-icon' }, h(Icon, { name: 'search', size: 15 })),
            h('input', {
              className: 'asb-input',
              value: query,
              onChange: (event) => setQuery(event.target.value),
              placeholder: '搜索股票或规则',
              'aria-label': '搜索播报记录',
            }),
          ),
          h(
            'div',
            { className: 'asb-filter-tabs', role: 'tablist', 'aria-label': '播报状态' },
            [
              ['all', '全部', counts.all],
              ['unread', '未读', counts.unread],
              ['important', '重要', counts.important],
            ].map(([id, label, count]) => h(
              'button',
              {
                key: id,
                type: 'button',
                role: 'tab',
                'aria-selected': status === id ? 'true' : 'false',
                className: cx('asb-filter-tab', status === id && 'is-active'),
                onClick: () => setStatus(id),
              },
              label,
              h('span', { className: 'asb-filter-count' }, count),
            )),
          ),
          h(
            'div',
            { className: 'asb-filter-tabs', role: 'tablist', 'aria-label': '播报日期' },
            [
              ['today', '今天'],
              ['yesterday', '昨天'],
              ['all', '全部日期'],
            ].map(([id, label]) => h(
              'button',
              {
                key: id,
                type: 'button',
                role: 'tab',
                'aria-selected': dateRange === id ? 'true' : 'false',
                className: cx('asb-filter-tab', dateRange === id && 'is-active'),
                onClick: () => setDateRange(id),
              },
              label,
            )),
          ),
          h('span', { className: 'asb-toolbar-note' }, `${filtered.length} 条记录`),
        ),
        filtered.length === 0
          ? h(EmptyState, {
              icon: 'bell',
              title: '没有符合条件的播报',
              desc: '调整筛选条件，或在交易时段点击“推演下一分钟”生成一条演示播报。',
            })
          : h(
              'div',
              { className: 'asb-event-list' },
              filtered.map((event) => h(EventRow, {
                key: event.id,
                event,
                onOpen: onOpenStock,
              })),
            ),
      );
    }


    function SettingsCard(props) {
      return h(
        'section',
        { className: cx('asb-card asb-settings-card', props.wide && 'asb-settings-card-wide') },
        h(
          'div',
          { className: 'asb-settings-head' },
          h('div', { className: 'asb-settings-title' }, props.title),
          props.desc ? h('div', { className: 'asb-settings-desc' }, props.desc) : null,
        ),
        props.children,
      );
    }

    function SettingRow(props) {
      return h(
        'div',
        { className: 'asb-setting-row' },
        h(
          'div',
          { className: 'asb-setting-info' },
          h('div', { className: 'asb-setting-label' }, props.label),
          props.hint ? h('div', { className: 'asb-setting-hint' }, props.hint) : null,
        ),
        h('div', { className: 'asb-setting-control' }, props.children),
      );
    }

    function ReviewPage(props) {
      const { view, onReview, onOpenStock, busy } = props;
      const reviews = view.reviews || [];
      const [selectedId, setSelectedId] = useState(reviews[0]?.id || null);
      const [targetDate, setTargetDate] = useState('auto');
      const [filter, setFilter] = useState('all');

      useEffect(() => {
        if (!selectedId && reviews[0]) setSelectedId(reviews[0].id);
      }, [reviews, selectedId]);

      const selected = reviews.find((review) => review.id === selectedId) || reviews[0] || null;
      const eventDates = [...new Set((view.events || []).map((event) => event.tradeDate).filter(Boolean))]
        .sort()
        .reverse();
      const statusLabels = { up: '上涨', down: '下跌', flat: '平盘', missing: '缺行情' };
      const allStocks = selected?.stocks || [];
      const stocks = allStocks.filter((stock) => filter === 'all' || stock.status === filter);
      const counts = {
        up: allStocks.filter((stock) => stock.status === 'up').length,
        down: allStocks.filter((stock) => stock.status === 'down').length,
        flat: allStocks.filter((stock) => stock.status === 'flat').length,
        missing: allStocks.filter((stock) => stock.status === 'missing').length,
      };
      const total = selected?.totalStocks || 0;
      const ratio = selected?.advanceRatio ?? 0;
      const seg = (value) => (total > 0 ? `${(value / total) * 100}%` : '0%');

      const runNow = () => {
        if (busy) return;
        onReview(targetDate === 'auto' ? undefined : targetDate);
      };

      return h(
        React.Fragment,
        null,
        h(PageHead, {
          title: '复盘',
          desc: '交易日 09:16、10:30、14:15 自动复盘上一交易日播报过的股票，统计复盘时上涨数量与占播报股票总数的比例；也可以在下方的“复盘对象”里选任意日期手动触发。',
          actions: h(
            'div',
            { className: 'asb-page-actions' },
            h(
              'select',
              {
                className: 'asb-select asb-select-sm asb-review-date',
                value: targetDate,
                onChange: (event) => setTargetDate(event.target.value),
                'aria-label': '复盘对象日期',
              },
              h('option', { value: 'auto' }, '上一交易日'),
              eventDates.map((date) => h('option', { key: date, value: date }, `${date} 播报`)),
            ),
            h(Button, {
              variant: 'primary',
              size: 'sm',
              icon: busy ? 'clock' : 'activity',
              onClick: runNow,
              disabled: busy,
            }, busy ? '复盘中…' : '立即复盘'),
          ),
        }),
        selected
          ? h(
              React.Fragment,
              null,
              h(
                'section',
                { className: `asb-review-hero tone-${toneOf(selected.avgChangePct)}` },
                h(
                  'div',
                  { className: 'asb-review-hero-main' },
                  h('div', { className: 'asb-review-eyebrow' }, `${selected.targetDate} 播报 · ${selected.trigger === 'scheduled' ? `${selected.slot || selected.reviewTime || '自动'} 自动复盘` : '手动复盘'}`),
                  h(
                    'div',
                    { className: 'asb-review-score' },
                    h('strong', null, fmt(ratio, 2)),
                    h('span', null, '%'),
                    h('small', null, '上涨占比'),
                  ),
                  h('div', { className: 'asb-review-score-sub' },
                    `上涨 ${selected.upCount} / 播报股票 ${selected.totalStocks}`,
                    selected.missingCount > 0 ? ` · 缺行情 ${selected.missingCount} 只` : '',
                  ),
                  h(
                    'div',
                    { className: 'asb-review-bar', title: '上涨 / 下跌 / 平盘 / 缺行情' },
                    h('span', { className: 'is-up', style: { width: seg(counts.up) } }),
                    h('span', { className: 'is-down', style: { width: seg(counts.down) } }),
                    h('span', { className: 'is-flat', style: { width: seg(counts.flat) } }),
                    h('span', { className: 'is-missing', style: { width: seg(counts.missing) } }),
                  ),
                  h(
                    'div',
                    { className: 'asb-review-legend' },
                    h('span', { className: 'is-up' }, `上涨 ${counts.up}`),
                    h('span', { className: 'is-down' }, `下跌 ${counts.down}`),
                    h('span', { className: 'is-flat' }, `平盘 ${counts.flat}`),
                    h('span', { className: 'is-missing' }, `缺行情 ${counts.missing}`),
                  ),
                ),
                h(
                  'div',
                  { className: 'asb-review-meta' },
                  h('div', null, h('span', null, '复盘时间'), h('strong', null, dateTimeOf(selected.performedAt))),
                  h('div', null, h('span', null, '播报事件'), h('strong', null, `${selected.eventCount} 条 / ${selected.totalStocks} 只`)),
                  h('div', null, h('span', null, '平均涨幅'), h('strong', { className: `is-${toneOf(selected.avgChangePct)}` }, fmtPct(selected.avgChangePct))),
                  h('div', null, h('span', null, '有效行情'), h('strong', null, `${selected.validCount} 只 · ${fmt(selected.advanceRatioValid, 1)}% 上涨`)),
                ),
              ),
              h(
                'div',
                { className: 'asb-review-grid' },
                h(
                  'section',
                  { className: 'asb-card asb-review-table-card' },
                  h(SectionHead, {
                    title: '播报股票复盘明细',
                    count: `${stocks.length} 只`,
                    extra: h(
                      'div',
                      { className: 'asb-review-filters' },
                      [['all', '全部'], ['up', '上涨'], ['down', '下跌'], ['flat', '平盘'], ['missing', '缺行情']].map(([id, label]) => h(
                        'button',
                        {
                          key: id,
                          type: 'button',
                          className: cx('asb-chip-btn', filter === id && 'is-active'),
                          onClick: () => setFilter(id),
                        },
                        `${label}${id === 'all' ? ` ${allStocks.length}` : counts[id] ? ` ${counts[id]}` : ''}`,
                      )),
                    ),
                  }),
                  allStocks.length === 0
                    ? h('div', { className: 'asb-review-history-note' }, '该历史记录只保留了汇总统计，股票明细未加载。选择最近的复盘记录可查看明细。')
                    : h(
                        'div',
                        { className: 'asb-review-table' },
                        h(
                          'div',
                          { className: 'asb-review-row is-head' },
                          h('span', null, '股票'),
                          h('span', { className: 'num' }, '播报'),
                          h('span', { className: 'num' }, '播报时'),
                          h('span', { className: 'num' }, '复盘价'),
                          h('span', { className: 'num' }, '复盘涨幅'),
                          h('span', { className: 'num' }, '状态'),
                        ),
                        stocks.map((stock) => h(
                          'button',
                          {
                            key: stock.code,
                            type: 'button',
                            className: 'asb-review-row',
                            onClick: () => onOpenStock?.(stock.code),
                          },
                          h('span', { className: 'asb-review-stock' },
                            h('strong', null, stock.name),
                            h('small', null, `${stock.code} · ${stock.industry || '—'}`),
                          ),
                          h('span', { className: 'num' }, `${stock.eventCount} 条`),
                          h('span', { className: 'num' }, fmtPct(stock.eventChangePct)),
                          h('span', { className: 'num' }, fmtPrice(stock.reviewPrice)),
                          h('span', { className: `num is-${toneOf(stock.reviewChangePct)}` }, fmtPct(stock.reviewChangePct)),
                          h('span', { className: `asb-review-status is-${stock.status}` }, statusLabels[stock.status] || stock.status),
                        )),
                      ),
                ),
                h(
                  'aside',
                  { className: 'asb-card asb-review-history-card' },
                  h(SectionHead, { title: '复盘历史', count: `${reviews.length} 次` }),
                  reviews.length === 0
                    ? h('div', { className: 'asb-review-history-note' }, '暂无历史复盘。')
                    : reviews.map((review) => h(
                        'button',
                        {
                          key: review.id,
                          type: 'button',
                          className: cx('asb-review-history-row', review.id === selected.id && 'is-active'),
                          onClick: () => setSelectedId(review.id),
                        },
                        h('span', { className: 'asb-review-history-date' },
                          h('strong', null, review.targetDate),
                          h('small', null, `${dateTimeOf(review.performedAt)} · ${review.trigger === 'scheduled' ? '自动' : '手动'}`),
                        ),
                        h('span', { className: 'asb-review-history-stats' },
                          h('strong', { className: `is-${toneOf(review.avgChangePct)}` }, `${fmt(review.advanceRatio, 1)}%`),
                          h('small', null, `${review.upCount}/${review.totalStocks} 上涨`),
                        ),
                      )),
                ),
              ),
            )
          : h(
              'div',
              { className: 'asb-card' },
              h(EmptyState, {
                icon: 'activity',
                title: '还没有复盘记录',
                desc: '每个交易日 09:16、10:30、14:15 会自动复盘上一交易日播报的股票；也可以点击右上角“立即复盘”手动统计。',
              }),
            ),
      );
    }

    function SettingsPage(props) {
      const { view, act, push, onDemo, busy, onImport, onExport, onReset, onShowDocs } = props;
      const [draft, setDraft] = useState(() => ({ ...view.settings }));
      const [keyInput, setKeyInput] = useState('');
      const [saving, setSaving] = useState(false);
      const [savingKey, setSavingKey] = useState(false);
      const [testing, setTesting] = useState(false);
      const [testingProvider, setTestingProvider] = useState(false);
      const [providerTest, setProviderTest] = useState(null);
      const [refreshingQuotes, setRefreshingQuotes] = useState(false);
      const [feishuWebhook, setFeishuWebhook] = useState('');
      const [feishuSecret, setFeishuSecret] = useState('');
      const [feishuClearSecret, setFeishuClearSecret] = useState(false);
      const [feishuBusy, setFeishuBusy] = useState(false);
      const feishuStatus = view.feishu || {};
      const cloud = Boolean(view.cloud);
      const dirty = JSON.stringify(draft) !== JSON.stringify(view.settings);
      const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

      const testProvider = async () => {
        setTestingProvider(true);
        setProviderTest(null);
        try {
          const response = await act('test_provider', { provider: draft.provider });
          const result = response.result || {};
          setProviderTest(result);
          if (result.ok) {
            push(`数据源连接正常 · ${result.latencyMs}ms · ${result.sample?.name || ''} ${fmtPrice(result.sample?.price)}`, 'success');
          } else {
            push(`数据源连接失败：${result.error || '未知错误'}`, 'error');
          }
        } catch {
          // act already reported the failure.
        } finally {
          setTestingProvider(false);
        }
      };

      const refreshQuotes = async () => {
        setRefreshingQuotes(true);
        try {
          const response = await act('refresh_quotes');
          const result = response.result || {};
          const failed = (result.errors || []).length;
          push(
            `行情已刷新：${result.quotes || 0} 只成功${failed ? `，${failed} 只跳过` : ''}`,
            failed ? 'info' : 'success',
          );
        } catch {
          // act already reported the failure.
        } finally {
          setRefreshingQuotes(false);
        }
      };

      const save = async () => {
        setSaving(true);
        try {
          await act('save_settings', { settings: draft }, { toast: '设置已保存' });
        } catch {
          // act already reported the failure.
        } finally {
          setSaving(false);
        }
      };

      const saveKey = async () => {
        if (!keyInput.trim()) return;
        setSavingKey(true);
        try {
          await act('save_ai_key', { key: keyInput.trim() }, { toast: 'DeepSeek API Key 已保存到本机' });
          setKeyInput('');
        } catch {
          // act already reported the failure.
        } finally {
          setSavingKey(false);
        }
      };

      const clearKey = async () => {
        try {
          await act('clear_ai_key', {}, { toast: 'DeepSeek API Key 已移除' });
        } catch {
          // act already reported the failure.
        }
      };

      const testAI = async () => {
        setTesting(true);
        try {
          const response = await act('test_ai');
          const result = response.result || {};
          if (result.ok) push(`DeepSeek 连接正常 · ${result.latencyMs}ms`, 'success');
          else push(`DeepSeek 连接失败：${result.error || '未知错误'}`, 'error');
        } catch {
          // act already reported the failure.
        } finally {
          setTesting(false);
        }
      };

      const saveFeishu = async () => {
        setFeishuBusy(true);
        try {
          await act('save_feishu_config', {
            webhook: feishuWebhook,
            secret: feishuSecret,
            clearSecret: feishuClearSecret,
          }, { toast: '飞书配置已保存到本机' });
          setFeishuWebhook('');
          setFeishuSecret('');
          setFeishuClearSecret(false);
        } catch {
          // act already reported the failure.
        } finally {
          setFeishuBusy(false);
        }
      };

      const testFeishu = async () => {
        setFeishuBusy(true);
        try {
          await act('test_feishu');
          push('飞书测试消息已发送，请查看群聊', 'success');
        } catch {
          // act already reported the failure.
        } finally {
          setFeishuBusy(false);
        }
      };

      const clearFeishu = async () => {
        setFeishuBusy(true);
        try {
          await act('clear_feishu', {}, { toast: '飞书配置已移除' });
          setFeishuWebhook('');
          setFeishuSecret('');
          setFeishuClearSecret(false);
        } catch {
          // act already reported the failure.
        } finally {
          setFeishuBusy(false);
        }
      };

      const requestDesktop = async () => {
        if (typeof Notification === 'undefined') {
          push('当前浏览器不支持桌面通知', 'error');
          return;
        }
        let permission = 'denied';
        try {
          permission = await Notification.requestPermission();
        } catch {
          permission = 'denied';
        }
        setDraft((current) => ({
          ...current,
          desktopNotify: permission === 'granted',
          desktopPermission: permission,
        }));
        try {
          await act('save_settings', {
            settings: { desktopNotify: permission === 'granted', desktopPermission: permission },
          });
          if (permission === 'granted') push('桌面通知已开启', 'success');
          else push('浏览器未授予通知权限，仍会保留应用内提醒', 'info');
        } catch {
          // act already reported the failure.
        }
      };

      const ai = view.ai || {};
      const provider = view.provider || {};

      return h(
        'div',
        { className: 'asb-page-stack' },
        h(PageHead, {
          title: '系统设置',
          desc: '调整调度、AI 策略、通知与数据源。修改后需点击“保存设置”生效；API Key 单独保存在本机 profile。',
          actions: h(
            'div',
            { className: 'asb-page-actions' },
            h(Button, { variant: 'secondary', size: 'sm', icon: 'play', onClick: onDemo, disabled: busy }, busy ? '推演中…' : '立即推演'),
          ),
        }),
        h(
          'div',
          { className: 'asb-settings-grid' },
          h(SettingsCard, {
            title: '监控与调度',
            desc: '默认工作日 14:00 启动，持续监控至 15:00。',
          },
            h(SettingRow, {
              label: '实时监控',
              hint: '关闭后调度器不再取行情，但手动推演仍可用于验证规则。',
            }, h(Switch, {
              checked: Boolean(draft.monitorEnabled),
              onChange: () => set('monitorEnabled', !draft.monitorEnabled),
              label: '启用实时监控',
            })),
            h(SettingRow, {
              label: '监控时段',
              hint: '午间休市与非交易日自动跳过。',
            }, h(
              'div',
              { className: 'asb-inline' },
              h('input', {
                type: 'time',
                className: 'asb-input',
                value: draft.startTime,
                onChange: (event) => set('startTime', event.target.value),
                'aria-label': '监控开始时间',
              }),
              h('span', { className: 'asb-setting-sep' }, '至'),
              h('input', {
                type: 'time',
                className: 'asb-input',
                value: draft.endTime,
                onChange: (event) => set('endTime', event.target.value),
                'aria-label': '监控结束时间',
              }),
            )),
            h(SettingRow, {
              label: '行情间隔',
              hint: '默认 60 秒；演示可调低，生产建议不低于 30 秒。',
            }, h(
              'select',
              {
                className: 'asb-select asb-select-sm',
                value: String(draft.intervalSeconds),
                onChange: (event) => set('intervalSeconds', Number(event.target.value)),
                'aria-label': '行情间隔',
              },
              [30, 60, 120, 300].map((value) => h('option', { key: value, value: String(value) }, `${value} 秒`)),
            )),
            h(SettingRow, {
              label: '行情延迟容忍',
              hint: '超过该时长的行情不参与触发判定，避免延迟数据造成误报。',
            }, h(
              'select',
              {
                className: 'asb-select asb-select-sm',
                value: String(draft.quoteDelayToleranceSeconds ?? 120),
                onChange: (event) => set('quoteDelayToleranceSeconds', Number(event.target.value)),
                'aria-label': '行情延迟容忍',
              },
              [60, 120, 300].map((value) => h('option', { key: value, value: String(value) }, `${value} 秒`)),
            )),
            h(SettingRow, {
              label: '启动时自动开启',
              hint: '应用启动后若处于监控时段，立即开始取行情。',
            }, h(Switch, {
              checked: Boolean(draft.autoStart),
              onChange: () => set('autoStart', !draft.autoStart),
              label: '启动时自动开启监控',
            })),
            h(SettingRow, {
              label: '交易日自动复盘',
              hint: '每个交易日 09:16、10:30、14:15 自动复盘上一交易日播报的股票；手动复盘不受此开关影响。',
            }, h(Switch, {
              checked: draft.reviewEnabled !== false,
              onChange: () => set('reviewEnabled', draft.reviewEnabled === false),
              label: '交易日自动复盘',
            })),
            h(
              'div',
              { className: 'asb-setting-statusline' },
              h('span', { className: cx('asb-live-dot', view.monitor.running && 'is-live') }),
              h('span', null, `${phaseLabel(view.monitor.phase)} · 最近一轮 ${view.monitor.lastTickAt ? timeOf(view.monitor.lastTickAt) : '尚未执行'} · 累计 ${view.monitor.ticks} 轮`),
            ),
            view.monitor.lastError ? h(
              'div',
              { className: 'asb-setting-warn' },
              h(Icon, { name: 'alert', size: 12 }),
              h('span', null, view.monitor.lastError),
            ) : null,
          ),
          h(SettingsCard, {
            title: '消息提醒',
            desc: '应用内提醒与浏览器桌面通知相互独立。',
          },
            h(SettingRow, {
              label: '应用内提醒',
              hint: '顶部铃铛、未读计数与新播报 Toast。',
            }, h(Switch, {
              checked: Boolean(draft.inAppNotify),
              onChange: () => set('inAppNotify', !draft.inAppNotify),
              label: '启用应用内提醒',
            })),
            h(SettingRow, {
              label: '桌面通知',
              hint: '需要浏览器授权；AI 失败或行情异常不会阻断提醒。',
            }, h(
              'div',
              { className: 'asb-inline' },
              h(Switch, {
                checked: Boolean(draft.desktopNotify),
                onChange: () => {
                  if (!draft.desktopNotify) void requestDesktop();
                  else set('desktopNotify', false);
                },
                label: '启用桌面通知',
              }),
              h(Badge, {
                tone: draft.desktopPermission === 'granted' ? 'green' : draft.desktopPermission === 'denied' ? 'red' : 'gray',
              }, draft.desktopPermission === 'granted' ? '已授权' : draft.desktopPermission === 'denied' ? '已拒绝' : '未授权'),
            )),
            h(SettingRow, {
              label: '未读消息',
              hint: '打开播报卡片后自动标记已读。',
            }, h('span', { className: 'asb-setting-value' }, `${view.derived.unreadCount} 条未读`)),
          ),
          h(SettingsCard, {
            title: '飞书通知',
            desc: '通过飞书群机器人实时推送播报，并在复盘完成后推送复盘结果；云端模式下 Webhook 与签名密钥保存在 Supabase Edge Secrets。',
            wide: true,
          },
            h(
              'div',
              { className: 'asb-feishu-status' },
              h(Badge, { tone: feishuStatus.configured ? 'green' : 'gray' },
                feishuStatus.configured ? '已配置' : '未配置'),
              h('span', null, feishuStatus.configured ? feishuStatus.webhookMasked : '保存 Webhook 后即可发送'),
              feishuStatus.secretSet ? h(Badge, { tone: 'blue' }, '签名已启用') : null,
              feishuStatus.lastSentAt ? h('span', { className: 'asb-feishu-last' }, `最近发送 ${dateTimeOf(feishuStatus.lastSentAt)}`) : null,
            ),
            feishuStatus.lastError ? h(
              'div',
              { className: 'asb-setting-warn' },
              h(Icon, { name: 'alert', size: 12 }),
              h('span', null, feishuStatus.lastError),
            ) : null,
            h(
              'div',
              { className: 'asb-feishu-grid' },
              h(
                'label',
                { className: 'asb-field' },
                h('span', null, 'Webhook URL'),
                h('input', {
                  className: 'asb-input',
                  value: feishuWebhook,
                  onChange: (event) => setFeishuWebhook(event.target.value),
                  disabled: cloud,
                  placeholder: feishuStatus.configured ? '留空则保持当前 Webhook' : 'https://open.feishu.cn/open-apis/bot/v2/hook/…',
                  autoComplete: 'off',
                  spellCheck: false,
                }),
                h('span', { className: 'asb-field-hint' }, '飞书群 → 设置 → 群机器人 → 自定义机器人 → Webhook。'),
              ),
              h(
                'label',
                { className: 'asb-field' },
                h('span', null, '签名密钥（可选）'),
                h('input', {
                  className: 'asb-input',
                  type: 'password',
                  value: feishuSecret,
                  onChange: (event) => setFeishuSecret(event.target.value),
                  disabled: cloud,
                  placeholder: feishuStatus.secretSet ? '已配置，留空保持不变' : '机器人开启签名校验时填写',
                  autoComplete: 'new-password',
                }),
                h(
                  'label',
                  { className: 'asb-check' },
                  h('input', {
                    type: 'checkbox',
                    checked: feishuClearSecret,
                    onChange: (event) => setFeishuClearSecret(event.target.checked),
                  }),
                  h('span', null, '清除已保存的签名密钥'),
                ),
              ),
            ),
            h(
              'div',
              { className: 'asb-feishu-actions' },
              h(Button, { variant: 'primary', size: 'sm', icon: 'key', onClick: () => void saveFeishu(), disabled: feishuBusy || cloud }, feishuBusy ? '处理中…' : '保存飞书配置'),
              h(Button, { variant: 'secondary', size: 'sm', icon: 'activity', onClick: () => void testFeishu(), disabled: feishuBusy || !feishuStatus.configured }, '测试发送'),
              h(Button, { variant: 'danger', size: 'sm', icon: 'trash', onClick: () => void clearFeishu(), disabled: feishuBusy || !feishuStatus.configured || cloud }, '移除配置'),
            ),
            h(SettingRow, {
              label: '启用飞书通知',
              hint: '关闭后不再推送任何飞书消息；配置仍保留。',
            }, h(Switch, {
              checked: draft.feishuEnabled !== false,
              onChange: () => set('feishuEnabled', draft.feishuEnabled === false),
              label: '启用飞书通知',
            })),
            h(SettingRow, {
              label: '播报消息',
              hint: '每次规则触发并生成播报时实时推送。',
            }, h(Switch, {
              checked: draft.feishuNotifyEvents !== false,
              onChange: () => set('feishuNotifyEvents', draft.feishuNotifyEvents === false),
              label: '推送播报消息',
            })),
            h(SettingRow, {
              label: '复盘结果',
              hint: '每天 09:16、10:30、14:15 自动复盘或手动复盘完成后推送。',
            }, h(Switch, {
              checked: draft.feishuNotifyReviews !== false,
              onChange: () => set('feishuNotifyReviews', draft.feishuNotifyReviews === false),
              label: '推送复盘结果',
            })),
            h('div', { className: 'asb-field-hint' }, '以上三个开关随页面底部「保存设置」生效；Webhook/密钥保存后立即生效。'),
          ),
          h(SettingsCard, {
            title: 'DeepSeek 分析策略',
            desc: '默认“每只股票每天第一次触发分析”，在信息量与调用成本之间平衡。',
            wide: true,
          },
            h(
              'div',
              { className: 'asb-radio-cards', role: 'radiogroup', 'aria-label': 'AI 分析模式' },
              AI_MODES.map((mode) => h(
                'button',
                {
                  key: mode.id,
                  type: 'button',
                  role: 'radio',
                  'aria-checked': draft.aiMode === mode.id ? 'true' : 'false',
                  className: cx('asb-radio-card', draft.aiMode === mode.id && 'is-active'),
                  onClick: () => set('aiMode', mode.id),
                },
                h('span', { className: 'asb-radio-dot' }),
                h(
                  'span',
                  { className: 'asb-radio-text' },
                  h('strong', null, mode.title),
                  h('span', null, mode.desc),
                ),
                mode.id === 'first_per_day' ? h(Badge, { tone: 'blue' }, '默认') : null,
              )),
            ),
            h(
              'div',
              { className: 'asb-ai-config' },
              h(
                'div',
                { className: 'asb-ai-config-left' },
                h(Field, { label: '模型' },
                  h(
                    'select',
                    {
                      className: 'asb-select',
                      value: draft.aiModel,
                      onChange: (event) => set('aiModel', event.target.value),
                    },
                    h('option', { value: 'deepseek-chat' }, 'deepseek-chat'),
                    h('option', { value: 'deepseek-reasoner' }, 'deepseek-reasoner'),
                  ),
                ),
                h(
                  'div',
                  { className: 'asb-key-status' },
                  h(Badge, { tone: ai.configured ? 'green' : 'amber' }, ai.configured ? '已配置' : '未配置'),
                  h('span', null, ai.configured ? `${ai.masked} · ${ai.source === 'env' ? '环境变量' : '本机文件'}` : '未配置时使用本地结构化摘要，播报不受影响。'),
                ),
              ),
              h(
                'div',
                { className: 'asb-ai-config-right' },
                h(Field, {
                  label: 'DeepSeek API Key',
                  hint: '仅写入本机 profile 的 plugin-data 目录，权限 0600，不会返回到前端。',
                }, h('input', {
                  type: 'password',
                  className: 'asb-input',
                  value: keyInput,
                  onChange: (event) => setKeyInput(event.target.value),
                  placeholder: ai.configured ? '输入新 Key 以替换' : 'sk-...',
                  autoComplete: 'off',
                })),
                h(
                  'div',
                  { className: 'asb-inline asb-key-actions' },
                  h(Button, {
                    variant: 'primary',
                    size: 'sm',
                    onClick: () => void saveKey(),
                    disabled: !keyInput.trim() || savingKey,
                  }, savingKey ? '保存中…' : '保存 Key'),
                  h(Button, {
                    variant: 'secondary',
                    size: 'sm',
                    icon: 'activity',
                    onClick: () => void testAI(),
                    disabled: !ai.configured || testing,
                  }, testing ? '测试中…' : '测试连接'),
                  ai.configured && ai.source !== 'env' ? h(Button, {
                    variant: 'subtle',
                    size: 'sm',
                    onClick: () => void clearKey(),
                  }, '清除') : null,
                ),
              ),
            ),
          ),
          h(SettingsCard, {
            title: '行情数据源',
            desc: '业务代码只依赖 StockDataProvider 的四个方法，替换供应商不影响规则引擎与播报。',
          },
            h(SettingRow, {
              label: '当前数据源',
              hint: '东方财富为公开行情接口，个人研究用途；监控批量行情优先使用腾讯免费行情，腾讯失败时回退东方财富，东方财富仍用于详情、分时与全市场估值。生产请使用授权数据源。',
            }, h(
              'div',
              { className: 'asb-inline' },
              h(
                'select',
                {
                  className: 'asb-select asb-select-sm',
                  value: draft.provider || 'mock',
                  onChange: (event) => set('provider', event.target.value),
                  'aria-label': '行情数据源',
                },
                h('option', { value: 'mock' }, '内置 Mock（演示）'),
                h('option', { value: 'eastmoney' }, '东方财富（公开接口）'),
              ),
              h(Badge, { tone: (draft.provider || 'mock') === 'mock' ? 'amber' : 'green' }, (draft.provider || 'mock') === 'mock' ? 'Mock' : 'Live'),
            )),
            h(
              'div',
              { className: 'asb-provider-head' },
              h('div', { className: cx('asb-provider-mark', provider.mode === 'mock' && 'is-mock') }, h(Icon, { name: 'database', size: 17 })),
              h(
                'div',
                { className: 'asb-provider-info' },
                h('div', { className: 'asb-provider-name' }, provider.name || 'StockDataProvider'),
                h('div', { className: 'asb-provider-sub' }, provider.note || '数据适配器已就绪'),
              ),
              h(Badge, { tone: provider.mode === 'mock' ? 'amber' : 'green' }, provider.mode === 'mock' ? 'Mock' : 'Live'),
            ),
            h(
              'div',
              { className: 'asb-provider-caps' },
              (provider.capabilities || []).map((capability) => h('code', { key: capability }, capability)),
            ),
            h(
              'div',
              { className: 'asb-provider-actions' },
              h(Button, {
                variant: 'secondary',
                size: 'sm',
                icon: 'activity',
                onClick: () => void testProvider(),
                disabled: testingProvider,
              }, testingProvider ? '测试中…' : '测试连接'),
              h(Button, {
                variant: 'secondary',
                size: 'sm',
                icon: 'refresh',
                onClick: () => void refreshQuotes(),
                disabled: refreshingQuotes,
              }, refreshingQuotes ? '刷新中…' : '刷新行情'),
              h(Button, { variant: 'subtle', size: 'sm', icon: 'external', onClick: onShowDocs }, '接口定义'),
            ),
            providerTest ? h(
              'div',
              { className: cx('asb-provider-test', !providerTest.ok && 'is-error') },
              providerTest.ok
                ? h(
                    React.Fragment,
                    null,
                    h(Badge, { tone: 'green' }, '连接成功'),
                    h('span', null, `${providerTest.sample?.name || ''} ${fmtPrice(providerTest.sample?.price)} ${fmtPct(providerTest.sample?.changePct)}`),
                    h('span', null, `市值 ${fmtCap(providerTest.sample?.marketCap)} · 股息率 ${fmt(providerTest.sample?.dividendYield)}% · ${providerTest.latencyMs}ms`),
                  )
                : h(React.Fragment, null,
                    h(Badge, { tone: 'red' }, '连接失败'),
                    h('span', null, providerTest.error || '未知错误'),
                  ),
            ) : null,
            h(
              'div',
              { className: 'asb-provider-foot' },
              h('span', null, '接口：get_realtime_quote / get_stock_basic / get_historical_quotes / get_limit_statistics'),
            ),
          ),
          h(SettingsCard, {
            title: '数据管理',
            desc: '股票池、规则、播报记录统一保存在本机 DSH Profile。',
          },
            h(SettingRow, {
              label: '导入 / 导出',
              hint: '支持 CSV、JSON；导入按 6 位股票代码识别。',
            }, h(
              'div',
              { className: 'asb-inline' },
              h(Button, { variant: 'secondary', size: 'sm', icon: 'upload', onClick: onImport }, '导入'),
              h(Button, { variant: 'secondary', size: 'sm', icon: 'download', onClick: onExport }, '导出'),
            )),
            h(SettingRow, {
              label: '重置演示数据',
              hint: '恢复内置股票池与事件；DeepSeek Key 不受影响。',
            }, h(Button, { variant: 'danger', size: 'sm', icon: 'rotate', onClick: onReset }, '重置数据')),
            h(SettingRow, {
              label: '规则引擎版本',
              hint: '确定性求值，同一行情快照重复运行结果一致。',
            }, h('span', { className: 'asb-setting-value' }, 'Rule Engine v1')),
          ),
          h(SettingsCard, {
            title: '风险与边界',
            desc: '这是一个可直接接入真实行情 API 的插件基座，当前默认使用内置确定性 Mock 行情。',
            wide: true,
          },
            h(
              'div',
              { className: 'asb-disclaimer' },
              h(Icon, { name: 'shield', size: 15 }),
              h('p', null, '所有筛选与触发均由程序按配置规则判定，DeepSeek 只负责自然语言解释，不参与数值条件判断，也不构成投资建议。接入真实行情前，请确认数据供应商授权、交易所日历、停牌/退市/新股与涨跌停价格规则，并做好 API 失败、行情延迟与重复事件的处理。'),
            ),
          ),
        ),
        h(
          'div',
          { className: cx('asb-settings-savebar', dirty && 'is-dirty') },
          h(
            'span',
            { className: 'asb-settings-save-state' },
            dirty ? '有未保存的修改' : '设置已保存',
          ),
          h(
            'div',
            { className: 'asb-inline' },
            dirty ? h(Button, {
              variant: 'subtle',
              size: 'sm',
              onClick: () => setDraft({ ...view.settings }),
            }, '放弃修改') : null,
            h(Button, {
              variant: 'primary',
              size: 'sm',
              icon: 'check',
              onClick: () => void save(),
              disabled: !dirty || saving,
            }, saving ? '保存中…' : '保存设置'),
          ),
        ),
      );
    }


    function IntradayChart(props) {
      const points = (props.points || []).filter((point) => Number.isFinite(Number(point.price)));
      const geometry = useMemo(() => {
        if (points.length < 2) return null;
        const W = 620;
        const H = 214;
        const pad = { left: 7, right: 56, top: 12, bottom: 36 };
        const priceBottom = H - 40;
        const prevClose = Number(props.prevClose) || points[0].price;
        let min = Math.min(prevClose, ...points.map((point) => point.price));
        let max = Math.max(prevClose, ...points.map((point) => point.price));
        const rawSpan = Math.max(max - min, prevClose * 0.012);
        min -= rawSpan * 0.16;
        max += rawSpan * 0.16;
        const span = max - min;
        const x = (index) => pad.left + (index / (points.length - 1)) * (W - pad.left - pad.right);
        const y = (value) => pad.top + ((max - value) / span) * (priceBottom - pad.top);
        const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(2)},${y(point.price).toFixed(2)}`).join(' ');
        const area = `${line} L${x(points.length - 1).toFixed(2)},${priceBottom} L${x(0).toFixed(2)},${priceBottom} Z`;
        const avgLine = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(2)},${y(point.avg || point.price).toFixed(2)}`).join(' ');
        const gridValues = Array.from({ length: 5 }, (_, index) => min + (span * index) / 4);
        const maxVolume = Math.max(...points.map((point) => Number(point.volume) || 0), 0.0001);
        const volumeTop = H - 32;
        const volumeHeight = 19;
        const barWidth = Math.max(1, (W - pad.left - pad.right) / points.length - 0.3);
        const labelIndices = [...new Set([0, Math.floor((points.length - 1) * 0.25), Math.floor((points.length - 1) * 0.5), Math.floor((points.length - 1) * 0.75), points.length - 1])];
        const last = points[points.length - 1];
        return {
          W, H, pad, priceBottom, min, max, prevClose, x, y, line, area, avgLine,
          gridValues, maxVolume, volumeTop, volumeHeight, barWidth, labelIndices, last,
        };
      }, [points, props.prevClose]);

      if (!geometry) {
        return h('div', { className: 'asb-chart-empty' }, '当日分时数据暂不可用');
      }
      const up = geometry.last.price >= geometry.prevClose;
      const lineColor = up ? 'var(--asb-up)' : 'var(--asb-down)';
      return h(
        'svg',
        {
          className: 'asb-chart',
          viewBox: `0 0 ${geometry.W} ${geometry.H}`,
          role: 'img',
          'aria-label': '当日分时走势图',
        },
        h(
          'defs',
          null,
          h(
            'linearGradient',
            { id: 'asb-chart-fill', x1: '0', y1: '0', x2: '0', y2: '1' },
            h('stop', { offset: '0%', stopColor: up ? 'var(--asb-up)' : 'var(--asb-down)', stopOpacity: '0.16' }),
            h('stop', { offset: '100%', stopColor: up ? 'var(--asb-up)' : 'var(--asb-down)', stopOpacity: '0.01' }),
          ),
        ),
        geometry.gridValues.map((value, index) => h(
          'g',
          { key: `grid-${index}` },
          h('line', {
            x1: geometry.pad.left,
            x2: geometry.W - geometry.pad.right,
            y1: geometry.y(value),
            y2: geometry.y(value),
            stroke: 'var(--asb-line)',
            strokeWidth: '0.7',
            strokeDasharray: index === 0 ? '0' : '2 4',
          }),
          h(
            'text',
            { x: geometry.W - geometry.pad.right + 5, y: geometry.y(value) + 3, textAnchor: 'start' },
            geometry.max - geometry.min > 20 ? value.toFixed(1) : value.toFixed(2),
          ),
        )),
        h('line', {
          x1: geometry.pad.left,
          x2: geometry.W - geometry.pad.right,
          y1: geometry.y(geometry.prevClose),
          y2: geometry.y(geometry.prevClose),
          stroke: 'var(--asb-muted)',
          strokeWidth: '0.8',
          strokeDasharray: '5 5',
          opacity: '0.68',
        }),
        h('text', {
          x: geometry.pad.left + 2,
          y: geometry.y(geometry.prevClose) - 4,
          fill: 'var(--asb-muted)',
          fontSize: '8',
        }, '昨收'),
        h('path', { d: geometry.area, fill: 'url(#asb-chart-fill)' }),
        h('path', {
          d: geometry.avgLine,
          fill: 'none',
          stroke: 'var(--asb-warn)',
          strokeWidth: '1.15',
          strokeLinejoin: 'round',
          strokeLinecap: 'round',
          opacity: '0.95',
          vectorEffect: 'non-scaling-stroke',
        }),
        h('path', {
          d: geometry.line,
          fill: 'none',
          stroke: lineColor,
          strokeWidth: '1.45',
          strokeLinejoin: 'round',
          strokeLinecap: 'round',
          vectorEffect: 'non-scaling-stroke',
        }),
        points.map((point, index) => h('rect', {
          key: `vol-${index}`,
          x: geometry.x(index) - geometry.barWidth / 2,
          y: geometry.volumeTop - ((Number(point.volume) || 0) / geometry.maxVolume) * geometry.volumeHeight,
          width: geometry.barWidth,
          height: Math.max(0.6, ((Number(point.volume) || 0) / geometry.maxVolume) * geometry.volumeHeight),
          fill: up ? 'var(--asb-up)' : 'var(--asb-down)',
          opacity: '0.16',
        })),
        h('circle', {
          cx: geometry.x(points.length - 1),
          cy: geometry.y(geometry.last.price),
          r: '2.6',
          fill: lineColor,
          stroke: 'var(--asb-surface)',
          strokeWidth: '1.2',
        }),
        h('text', {
          x: Math.min(geometry.x(points.length - 1) + 6, geometry.W - geometry.pad.right + 2),
          y: geometry.y(geometry.last.price) - 5,
          fill: lineColor,
          fontSize: '9',
          fontWeight: '600',
        }, geometry.last.price.toFixed(2)),
        geometry.labelIndices.map((index) => h(
          'text',
          {
            key: `time-${index}`,
            x: geometry.x(index),
            y: geometry.H - 10,
            textAnchor: index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle',
          },
          points[index]?.time || '',
        )),
      );
    }

    function DrawerSection(props) {
      return h(
        'section',
        { className: 'asb-drawer-section' },
        h(
          'div',
          { className: 'asb-drawer-section-head' },
          h('div', { className: 'asb-drawer-section-title' }, props.title),
          props.extra || null,
        ),
        props.children,
      );
    }

    function StockDrawer(props) {
      const { drawer, view, act, push, onClose, onAction, onRequestExclude, onEditTags } = props;
      const code = drawer?.code || null;
      const eventId = drawer?.eventId || null;
      const [detail, setDetail] = useState(null);
      const [loading, setLoading] = useState(false);
      const [error, setError] = useState(null);
      const [reloadKey, setReloadKey] = useState(0);
      const [range, setRange] = useState('m1');
      const [analysisOverride, setAnalysisOverride] = useState(null);
      const [analyzing, setAnalyzing] = useState(false);
      const panelRef = useRef(null);

      useEffect(() => {
        if (!code) return undefined;
        let alive = true;
        setLoading(true);
        setError(null);
        setDetail(null);
        setAnalysisOverride(null);
        setRange('m1');
        fetchStock(code)
          .then((payload) => {
            if (alive) setDetail(payload.detail);
          })
          .catch((loadError) => {
            if (alive) setError(loadError.message);
          })
          .finally(() => {
            if (alive) setLoading(false);
          });
        return () => {
          alive = false;
        };
      }, [code, eventId, reloadKey]);

      useEffect(() => {
        if (!drawer) return undefined;
        const onKey = (event) => {
          if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        const timer = setTimeout(() => panelRef.current?.querySelector('button')?.focus(), 40);
        return () => {
          document.removeEventListener('keydown', onKey);
          clearTimeout(timer);
        };
      }, [drawer, onClose]);

      if (!drawer) return null;
      const liveStock = view.stocks.find((stock) => stock.code === drawer.code);
      const stock = detail?.stock || liveStock;
      const liveEvent = drawer.eventId
        ? view.events.find((item) => item.id === drawer.eventId)
        : view.events.find((item) => item.code === drawer.code);
      const event = liveEvent || detail?.events.find((item) => item.id === drawer.eventId) || detail?.events[0] || null;
      const analysis = analysisOverride || event?.analysis || detail?.latestAnalysis || null;
      const reasonList = event?.reasons?.length
        ? event.reasons
        : [
            ...((detail?.poolEvaluation?.matched || []).map((item) => ({ ...item, source: 'pool' }))),
            ...((detail?.monitorEvaluations || []).flatMap((item) => item.evaluation.matched.map((matched) => ({ ...matched, source: 'monitor' })))),
          ];
      const limit = stock?.limitStats?.[range] || { up: 0, down: 0 };

      const analyze = async () => {
        setAnalyzing(true);
        try {
          const response = await act('analyze_stock', { code: drawer.code, eventId: event?.id || null });
          setAnalysisOverride(response.result);
          push('AI 分析已更新', 'success');
        } catch {
          // act already reported the failure.
        } finally {
          setAnalyzing(false);
        }
      };

      return h(
        'div',
        {
          className: 'asb-drawer-backdrop',
          onMouseDown: (mouseEvent) => {
            if (mouseEvent.target === mouseEvent.currentTarget) onClose();
          },
        },
        h(
          'aside',
          { className: 'asb-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': stock ? `${stock.name} 股票详情` : '股票详情', ref: panelRef },
          h(
            'div',
            { className: 'asb-drawer-head' },
            h(
              'div',
              { className: 'asb-drawer-head-main' },
              h(
                'div',
                { className: 'asb-drawer-title-row' },
                h('span', { className: 'asb-drawer-name' }, stock?.name || '加载中'),
                h('span', { className: 'asb-drawer-code' }, stock?.code || drawer.code),
                stock ? h(Badge, { tone: statusOf(stock).tone, dot: true }, statusOf(stock).label) : null,
                stock ? h(Badge, { tone: stock.origin === 'manual' ? 'violet' : 'gray' }, stock.origin === 'manual' ? '人工添加' : '自动筛选') : null,
              ),
              h(
                'div',
                { className: 'asb-drawer-tags' },
                (stock?.tags || []).map((tag) => h('span', { key: tag, className: 'asb-chip' }, tag)),
                (stock?.tags || []).length === 0 ? h('span', { className: 'asb-muted-text' }, '暂无标签') : null,
              ),
            ),
            h(
              'div',
              { className: 'asb-drawer-head-actions' },
              h(IconButton, { icon: 'edit', title: '编辑标签与备注', onClick: () => stock && onEditTags(stock) }),
              h(IconButton, { icon: 'close', title: '关闭', onClick: onClose }),
            ),
            stock ? h(
              'div',
              { className: 'asb-drawer-quote' },
              h('span', { className: cx('asb-drawer-price', `is-${toneOf(stock.quote?.changePct)}`) }, fmtPrice(stock.quote?.price)),
              h('span', { className: cx('asb-drawer-change', `is-${toneOf(stock.quote?.changePct)}`) }, fmtPct(stock.quote?.changePct)),
              h('span', { className: 'asb-drawer-quote-meta' }, `昨收 ${fmtPrice(stock.quote?.prevClose)} · 更新于 ${timeOf(stock.quote?.updatedAt)}`),
              event ? h('span', { className: 'asb-drawer-quote-event' }, `触发 ${timeOf(event.triggeredAt)} · ${event.ruleName}`) : null,
            ) : null,
          ),
          h(
            'div',
            { className: 'asb-drawer-body' },
            loading
              ? h(
                  'div',
                  { className: 'asb-drawer-loading' },
                  h(Skeleton, { className: 'is-wide' }),
                  h(Skeleton, { className: 'is-wide' }),
                  h(Skeleton, { className: 'is-wide' }),
                )
              : error
                ? h(EmptyState, {
                    icon: 'alert',
                    title: '股票详情加载失败',
                    desc: error,
                    action: h(Button, { variant: 'secondary', size: 'sm', icon: 'refresh', onClick: () => setReloadKey((key) => key + 1) }, '重试'),
                  })
                : stock
                  ? h(
                      React.Fragment,
                      null,
                      h(DrawerSection, { title: '行情' },
                        h(
                          'div',
                          { className: 'asb-detail-grid' },
                          [
                            ['现价', fmtPrice(stock.quote?.price), toneOf(stock.quote?.changePct)],
                            ['涨跌幅', fmtPct(stock.quote?.changePct), toneOf(stock.quote?.changePct)],
                            ['今开', fmtPrice(stock.quote?.open), ''],
                            ['最高', fmtPrice(stock.quote?.high), 'up'],
                            ['最低', fmtPrice(stock.quote?.low), 'down'],
                            ['成交额', fmtAmount(stock.quote?.amount), ''],
                            ['换手率', `${fmt(stock.quote?.turnoverRate)}%`, ''],
                            ['量比', fmt(stock.quote?.volumeRatio), ''],
                          ].map(([label, value, tone]) => h(
                            'div',
                            { key: label, className: 'asb-detail-item' },
                            h('span', { className: 'asb-detail-label' }, label),
                            h('span', { className: cx('asb-detail-value', tone && `is-${tone}`) }, value),
                          )),
                        ),
                      ),
                      h(DrawerSection, { title: '基本面' },
                        h(
                          'div',
                          { className: 'asb-detail-grid' },
                          [
                            ['总市值', fmtCap(stock.fundamentals?.marketCap)],
                            ['流通市值', fmtCap(stock.fundamentals?.floatMarketCap)],
                            ['PE(TTM)', fmt(stock.fundamentals?.peTtm, 1)],
                            ['PB', fmt(stock.fundamentals?.pb)],
                            ['股息率', `${fmt(stock.fundamentals?.dividendYield)}%`],
                            ['ROE', `${fmt(stock.fundamentals?.roe)}%`],
                            ['所属行业', stock.industry],
                            ['报告期', stock.fundamentals?.reportDate || '—'],
                          ].map(([label, value]) => h(
                            'div',
                            { key: label, className: 'asb-detail-item' },
                            h('span', { className: 'asb-detail-label' }, label),
                            h('span', { className: 'asb-detail-value' }, value),
                          )),
                        ),
                      ),
                      h(DrawerSection, {
                        title: '当日走势',
                        extra: h(
                          'div',
                          { className: 'asb-chart-legend' },
                          h('span', { className: 'is-line' }, '价格'),
                          h('span', { className: 'is-avg' }, '均价'),
                          h('span', { className: 'is-prev' }, '昨收'),
                        ),
                      },
                        h('div', { className: 'asb-chart-wrap' }, h(IntradayChart, {
                          points: detail?.intraday || [],
                          prevClose: stock.quote?.prevClose,
                        })),
                      ),
                      h(DrawerSection, {
                        title: '涨跌停统计',
                        extra: h(
                          'div',
                          { className: 'asb-filter-tabs asb-limit-tabs' },
                          [
                            ['d5', '近5日'],
                            ['m1', '近1月'],
                            ['m3', '近3月'],
                            ['y1', '近1年'],
                          ].map(([id, label]) => h(
                            'button',
                            {
                              key: id,
                              type: 'button',
                              className: cx('asb-filter-tab', range === id && 'is-active'),
                              onClick: () => setRange(id),
                            },
                            label,
                          )),
                        ),
                      },
                        h(
                          'div',
                          { className: 'asb-limit-grid' },
                          h(
                            'div',
                            { className: 'asb-limit-card is-up' },
                            h('span', { className: 'asb-limit-label' }, '涨停次数'),
                            h('strong', { className: 'asb-limit-value' }, limit.up),
                            h('span', { className: 'asb-limit-unit' }, '次'),
                          ),
                          h(
                            'div',
                            { className: 'asb-limit-card is-down' },
                            h('span', { className: 'asb-limit-label' }, '跌停次数'),
                            h('strong', { className: 'asb-limit-value' }, limit.down),
                            h('span', { className: 'asb-limit-unit' }, '次'),
                          ),
                          h(
                            'div',
                            { className: 'asb-limit-meta' },
                            h('span', null, `近1月涨停 ${stock.limitStats?.m1?.up || 0} 次`),
                            h('span', null, `近1月跌停 ${stock.limitStats?.m1?.down || 0} 次`),
                            h('span', null, `近1年涨停 ${stock.limitStats?.y1?.up || 0} 次`),
                          ),
                        ),
                      ),
                      h(DrawerSection, {
                        title: '触发原因',
                        extra: event
                          ? h(Badge, { tone: event.level >= 2 ? 'amber' : 'blue' }, `${event.levelLabel} · ${timeOf(event.triggeredAt)}`)
                          : h(Badge, { tone: 'gray' }, '当前状态'),
                      },
                        reasonList.length > 0
                          ? h(
                              'div',
                              { className: 'asb-reason-list' },
                              reasonList.map((reason, index) => h(
                                'div',
                                { key: `${reason.field}-${index}`, className: 'asb-reason-item' },
                                h('span', { className: 'asb-reason-check' }, h(Icon, { name: 'check', size: 11 })),
                                h(
                                  'span',
                                  { className: 'asb-reason-body' },
                                  h('span', { className: 'asb-reason-label' }, reason.label),
                                  h('span', { className: 'asb-reason-cond' }, reason.text),
                                ),
                                h('span', { className: 'asb-reason-actual' }, reason.actualText),
                              )),
                            )
                          : h('div', { className: 'asb-muted-text' }, '当前没有已记录的触发条件；该股票可能在池内但今日未触发。'),
                      ),
                      h(DrawerSection, {
                        title: 'AI 分析',
                        extra: h(
                          'div',
                          { className: 'asb-inline' },
                          h(Badge, { tone: aiBadge(analysis).tone }, aiBadge(analysis).label),
                          h(Button, {
                            variant: 'secondary',
                            size: 'sm',
                            icon: 'sparkles',
                            onClick: () => void analyze(),
                            disabled: analyzing || analysis?.status === 'pending',
                          }, analyzing ? '分析中…' : analysis ? '重新分析' : '生成分析'),
                        ),
                      },
                        !analysis
                          ? h('div', { className: 'asb-ai-empty' }, '暂无 AI 分析。点击“生成分析”让 DeepSeek 基于已采集数据生成摘要；失败时会自动使用本地模板。')
                          : analysis.status === 'pending'
                            ? h('div', { className: 'asb-ai-pending' }, h(Icon, { name: 'clock', size: 15 }), 'AI 正在生成摘要，播报和规则判断不受影响。')
                            : analysis.status === 'skipped'
                              ? h('div', { className: 'asb-ai-skipped' }, h(Icon, { name: 'info', size: 15 }), analysis.reason || '按当前 AI 策略跳过本次分析。')
                              : h(
                                  'div',
                                  { className: 'asb-ai-panel' },
                                  h('p', { className: 'asb-ai-summary' }, analysis.summary),
                                  (analysis.points || []).length > 0
                                    ? h(
                                        'ul',
                                        { className: 'asb-ai-points' },
                                        analysis.points.map((point, index) => h('li', { key: index }, point)),
                                      )
                                    : null,
                                  analysis.risk ? h(
                                    'div',
                                    { className: 'asb-ai-risk' },
                                    h(Icon, { name: 'alert', size: 12 }),
                                    h('span', null, analysis.risk),
                                  ) : null,
                                  h(
                                    'div',
                                    { className: 'asb-ai-meta' },
                                    h('span', null, analysis.provider === 'deepseek' ? `DeepSeek · ${analysis.model || ''}` : analysis.provider === 'local' ? '本地结构化摘要' : '演示分析'),
                                    h('span', null, dateTimeOf(analysis.generatedAt)),
                                    analysis.reason ? h('span', { className: 'is-warn' }, analysis.reason) : null,
                                  ),
                                ),
                      ),
                      h(DrawerSection, { title: '近期动态' },
                        (detail?.timeline || []).length > 0
                          ? h(
                              'div',
                              { className: 'asb-timeline' },
                              detail.timeline.map((item) => h(
                                'div',
                                { key: item.id, className: 'asb-timeline-item' },
                                h(
                                  'div',
                                  { className: cx('asb-timeline-dot', `is-${item.type}`) },
                                  h(Icon, {
                                    name: item.type === 'event' ? 'zap' : item.type === 'ai' ? 'sparkles' : item.type === 'volume' ? 'activity' : 'trending',
                                    size: 11,
                                  }),
                                ),
                                h(
                                  'div',
                                  { className: 'asb-timeline-body' },
                                  h(
                                    'div',
                                    { className: 'asb-timeline-head' },
                                    h('span', { className: 'asb-timeline-title' }, item.title),
                                    h('span', { className: 'asb-timeline-time' }, timeOf(item.at)),
                                  ),
                                  h('div', { className: 'asb-timeline-text' }, item.text),
                                ),
                              )),
                            )
                          : h('div', { className: 'asb-muted-text' }, '暂无动态记录。'),
                      ),
                    )
                  : h(EmptyState, { icon: 'alert', title: '未找到股票', desc: '该股票可能已被删除或数据尚未同步。' }),
          ),
          h(
            'div',
            { className: 'asb-drawer-foot' },
            h('span', { className: 'asb-drawer-foot-note' }, '详情数据来自本机 Provider · 仅供研究'),
            h(
              'div',
              { className: 'asb-inline' },
              stock ? h(Button, { variant: 'secondary', size: 'sm', icon: 'edit', onClick: () => onEditTags(stock) }, '标签') : null,
              stock && !stock.deleted && !stock.excluded
                ? h(Button, { variant: 'danger', size: 'sm', icon: 'ban', onClick: () => onRequestExclude(stock) }, '加入排除名单')
                : null,
              stock && stock.excluded
                ? h(Button, {
                    variant: 'secondary',
                    size: 'sm',
                    icon: 'rotate',
                    onClick: () => { onAction('unexclude_stock', { code: stock.code }).catch(() => {}); },
                  }, '取消排除')
                : null,
              stock && stock.deleted
                ? h(Button, {
                    variant: 'secondary',
                    size: 'sm',
                    icon: 'rotate',
                    onClick: () => { onAction('restore_stock', { code: stock.code }).catch(() => {}); },
                  }, '恢复股票')
                : null,
              h(Button, { variant: 'primary', size: 'sm', onClick: onClose }, '关闭'),
            ),
          ),
        ),
      );
    }

    function ConfirmModal(props) {
      const { modal, close } = props;
      const [busy, setBusy] = useState(false);
      const confirm = async () => {
        setBusy(true);
        try {
          await modal.onConfirm();
          close();
        } catch {
          // The action layer already surfaced a toast; keep the dialog open.
        } finally {
          setBusy(false);
        }
      };
      return h(
        Modal,
        {
          title: modal.title,
          onClose: close,
          footer: h(
            React.Fragment,
            null,
            h(Button, { variant: 'secondary', size: 'sm', onClick: close, disabled: busy }, '取消'),
            h(Button, {
              variant: modal.tone === 'danger' ? 'danger' : 'primary',
              size: 'sm',
              onClick: () => void confirm(),
              disabled: busy,
            }, busy ? '处理中…' : modal.confirmLabel || '确认'),
          ),
        },
        h(
          'div',
          { className: 'asb-confirm' },
          h('div', { className: cx('asb-confirm-icon', modal.tone === 'danger' && 'is-danger') }, h(Icon, { name: 'alert', size: 19 })),
          h('p', null, modal.desc),
        ),
      );
    }

    function AddStockModal(props) {
      const { view, act, close, push } = props;
      const [query, setQuery] = useState('');
      const [selectedCode, setSelectedCode] = useState(null);
      const [tags, setTags] = useState('');
      const [note, setNote] = useState('');
      const [saving, setSaving] = useState(false);
      const results = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        return view.catalog
          .filter((entry) => !keyword || `${entry.code} ${entry.name} ${entry.industry}`.toLowerCase().includes(keyword))
          .slice(0, 9);
      }, [query, view.catalog]);
      const directCode = /^\d{6}$/.test(query.trim()) ? query.trim() : null;
      const directMissing = directCode && !view.catalog.some((entry) => entry.code === directCode);
      const directEntry = directMissing
        ? {
            code: directCode,
            name: `代码 ${directCode}`,
            industry: '数据源实时查询',
            marketCap: null,
            dividendYield: null,
            inPool: false,
            direct: true,
          }
        : null;
      const displayed = directEntry ? [directEntry, ...results] : results;
      const selected = view.catalog.find((entry) => entry.code === selectedCode)
        || (selectedCode === directCode ? directEntry : null)
        || null;
      const submit = async () => {
        if (!selected) return;
        setSaving(true);
        try {
          await act('add_stock', {
            code: selected.code,
            tags: tags.split(/[,，\s]+/).map((tag) => tag.trim()).filter(Boolean),
            note: note.trim(),
          }, { toast: `已将 ${selected.direct ? selected.code : selected.name} 加入股票池` });
          close();
        } catch {
          // act already reported the failure.
        } finally {
          setSaving(false);
        }
      };
      return h(
        Modal,
        {
          title: '添加股票',
          desc: '人工添加会直接进入监控池，不受市值 / 股息率自动筛选限制。',
          wide: true,
          onClose: close,
          footer: h(
            React.Fragment,
            null,
            h(Button, { variant: 'secondary', size: 'sm', onClick: close, disabled: saving }, '取消'),
            h(Button, {
              variant: 'primary',
              size: 'sm',
              icon: 'plus',
              onClick: () => void submit(),
              disabled: !selected || selected.inPool || saving,
            }, saving ? '添加中…' : selected?.inPool ? '已在池中' : '加入股票池'),          ),
        },
        h(
          'div',
          { className: 'asb-search asb-add-search' },
          h('span', { className: 'asb-search-icon' }, h(Icon, { name: 'search', size: 15 })),
          h('input', {
            className: 'asb-input',
            value: query,
            onChange: (event) => setQuery(event.target.value),
            placeholder: '输入代码或名称搜索，例如 600036 / 招商银行',
            autoFocus: true,
          }),
        ),
        h(
          'div',
          { className: 'asb-catalog-list' },
          displayed.length === 0
            ? h('div', { className: 'asb-muted-text' }, '没有匹配的股票；直接输入 6 位代码可向当前数据源查询。')
            : displayed.map((entry) => h(
                'button',
                {
                  key: entry.code,
                  type: 'button',
                  className: cx('asb-catalog-item', selectedCode === entry.code && 'is-selected'),
                  onClick: () => setSelectedCode(entry.code),
                  disabled: entry.inPool,
                },
                h(
                  'span',
                  { className: 'asb-catalog-main' },
                  h('span', { className: 'asb-catalog-name' }, entry.name),
                  h('span', { className: 'asb-catalog-code' }, entry.code),
                  h('span', { className: 'asb-catalog-industry' }, entry.industry),
                ),
                h(
                  'span',
                  { className: 'asb-catalog-metrics' },
                  entry.direct
                    ? h('span', null, '保存后从数据源拉取名称/市值/股息率')
                    : h(React.Fragment, null,
                        h('span', null, `市值 ${fmtCap(entry.marketCap)}`),
                        h('span', null, `股息 ${fmt(entry.dividendYield)}%`),
                      ),
                ),
                entry.inPool ? h(Badge, { tone: 'gray' }, '已在池中') : h(Icon, { name: 'plus', size: 15 }),
              )),
        ),
        selected ? h(
          'div',
          { className: 'asb-add-selected' },
          h(
            'div',
            { className: 'asb-add-selected-head' },
            h('span', { className: 'asb-add-selected-name' }, selected.name),
            h('span', { className: 'asb-add-selected-code' }, selected.code),
            h(Badge, { tone: 'blue' }, selected.industry),
          ),
          h(
            'div',
            { className: 'asb-add-fields' },
            h(Field, { label: '标签', hint: '最多 6 个，用逗号或空格分隔' },
              h('input', {
                className: 'asb-input',
                value: tags,
                onChange: (event) => setTags(event.target.value),
                placeholder: '例如：高股息 观察',
              })),
            h(Field, { label: '备注' },
              h('textarea', {
                className: 'asb-textarea',
                value: note,
                onChange: (event) => setNote(event.target.value),
                placeholder: '为什么关注这只股票？',
              })),
          ),
        ) : null,
      );
    }

    function ImportModal(props) {
      const { act, close, push } = props;
      const [text, setText] = useState('');
      const [result, setResult] = useState(null);
      const [saving, setSaving] = useState(false);
      const submit = async () => {
        if (!text.trim()) return;
        setSaving(true);
        try {
          const response = await act('import_stocks', { text });
          setResult(response.result);
          if (response.result?.added?.length) push(`已导入 ${response.result.added.length} 只股票`, 'success');
        } catch {
          // act already reported the failure.
        } finally {
          setSaving(false);
        }
      };
      const onFile = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => setText(String(reader.result || ''));
        reader.readAsText(file, 'utf-8');
      };
      return h(
        Modal,
        {
          title: '导入股票',
          desc: '支持 CSV / TXT / JSON 文本，自动识别 6 位股票代码；重复代码会跳过。',
          onClose: close,
          footer: h(
            React.Fragment,
            null,
            h(Button, { variant: 'secondary', size: 'sm', onClick: close }, result ? '完成' : '取消'),
            result ? null : h(Button, {
              variant: 'primary',
              size: 'sm',
              icon: 'upload',
              onClick: () => void submit(),
              disabled: !text.trim() || saving,
            }, saving ? '导入中…' : '开始导入'),
          ),
        },
        h(
          'div',
          { className: 'asb-file-row' },
          h('input', { type: 'file', accept: '.csv,.txt,.json', onChange: onFile, className: 'asb-file-input' }),
          h('span', { className: 'asb-muted-text' }, '或直接粘贴代码列表'),
        ),
        h('textarea', {
          className: 'asb-textarea asb-import-area',
          value: text,
          onChange: (event) => setText(event.target.value),
          placeholder: '600036,招商银行\n000001 平安银行\n600900\n# 以 # 开头的行会被忽略',
        }),
        result ? h(
          'div',
          { className: 'asb-import-result' },
          h('div', null, h(Badge, { tone: 'green' }, `新增 ${result.added.length}`), ` ${result.added.join('、') || '无'}`),
          result.skipped.length ? h('div', null, h(Badge, { tone: 'gray' }, `跳过 ${result.skipped.length}`), ` ${result.skipped.join('、')}`) : null,
          result.errors.length ? h(
            'div',
            { className: 'asb-import-errors' },
            h(Badge, { tone: 'red' }, `失败 ${result.errors.length}`),
            h('ul', null, result.errors.map((error) => h('li', { key: error }, error))),
          ) : null,
        ) : null,
      );
    }

    function ExportModal(props) {
      const { view, close, push } = props;
      const anchorRef = useRef(null);
      const triggerDownload = (content, filename, type) => {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);
        const anchor = anchorRef.current;
        if (!anchor) return;
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
      };
      const exportCsv = () => {
        const escape = (value) => `"${String(value == null ? '' : value).replace(/"/g, '""')}"`;
        const header = ['代码', '名称', '总市值(亿元)', '股息率(%)', '今日涨幅(%)', '近1月涨停', '近1月跌停', '状态', '来源', '标签', '备注'];
        const lines = view.stocks.map((stock) => [
          stock.code,
          stock.name,
          stock.fundamentals?.marketCap,
          stock.fundamentals?.dividendYield,
          stock.quote?.changePct,
          stock.limitStats?.m1?.up ?? 0,
          stock.limitStats?.m1?.down ?? 0,
          stock.statusLabel || statusOf(stock).label,
          stock.origin === 'manual' ? '人工添加' : '自动筛选',
          (stock.tags || []).join('|'),
          stock.note || '',
        ].map(escape).join(','));
        triggerDownload(`\uFEFF${header.join(',')}\n${lines.join('\n')}\n`, 'ashare-pool.csv', 'text/csv;charset=utf-8');
        push('已导出股票池 CSV', 'success');
        close();
      };
      const exportJson = () => {
        triggerDownload(JSON.stringify({
          version: 1,
          exportedAt: new Date().toISOString(),
          tradeDate: view.tradeDate,
          settings: view.settings,
          poolRules: view.poolRules,
          monitorRules: view.monitorRules,
          stocks: view.stocks,
          events: view.events,
        }, null, 2), 'ashare-broadcast.json', 'application/json;charset=utf-8');
        push('已导出完整 JSON 快照', 'success');
        close();
      };
      return h(
        Modal,
        {
          title: '导出数据',
          desc: 'CSV 适合在 Excel 中继续维护；JSON 包含规则、事件与完整快照。',
          onClose: close,
          footer: h(Button, { variant: 'secondary', size: 'sm', onClick: close }, '取消'),
        },
        h(
          'div',
          { className: 'asb-export-options' },
          h(
            'button',
            { type: 'button', className: 'asb-export-option', onClick: exportCsv },
            h('span', { className: 'asb-export-icon' }, h(Icon, { name: 'file', size: 18 })),
            h('span', null, h('strong', null, '导出 CSV'), h('span', null, `${view.stocks.length} 只股票 · 当前池与状态`)),
          ),
          h(
            'button',
            { type: 'button', className: 'asb-export-option', onClick: exportJson },
            h('span', { className: 'asb-export-icon' }, h(Icon, { name: 'database', size: 18 })),
            h('span', null, h('strong', null, '导出 JSON'), h('span', null, '含规则、事件、AI 摘要与设置')),
          ),
        ),
        h('a', { ref: anchorRef, className: 'asb-hidden-anchor', 'aria-hidden': 'true' }, ''),
      );
    }

    function TagsModal(props) {
      const { stock, act, close, onDone } = props;
      const [tags, setTags] = useState((stock.tags || []).join('，'));
      const [note, setNote] = useState(stock.note || '');
      const [saving, setSaving] = useState(false);
      const submit = async () => {
        setSaving(true);
        try {
          await act('update_stock', {
            code: stock.code,
            tags: tags.split(/[,，\s]+/).map((tag) => tag.trim()).filter(Boolean),
            note: note.trim(),
          }, { toast: '标签与备注已保存' });
          if (onDone) onDone();
          close();
        } catch {
          // act already reported the failure.
        } finally {
          setSaving(false);
        }
      };
      return h(
        Modal,
        {
          title: `编辑 ${stock.name}`,
          desc: `${stock.code} · 标签帮助检索，备注用于记录长期逻辑。`,
          onClose: close,
          footer: h(
            React.Fragment,
            null,
            h(Button, { variant: 'secondary', size: 'sm', onClick: close, disabled: saving }, '取消'),
            h(Button, { variant: 'primary', size: 'sm', onClick: () => void submit(), disabled: saving }, saving ? '保存中…' : '保存'),
          ),
        },
        h(Field, { label: '标签', hint: '最多 6 个，用逗号或空格分隔' },
          h('input', { className: 'asb-input', value: tags, onChange: (event) => setTags(event.target.value), placeholder: '高股息 煤炭 观察' })),
        h(Field, { label: '备注', className: 'asb-field-gap' },
          h('textarea', { className: 'asb-textarea', value: note, onChange: (event) => setNote(event.target.value), placeholder: '记录关注逻辑、风险点或交易计划' })),
      );
    }

    function RuleModal(props) {
      const { kind, rule, view, act, close, push } = props;
      const isMonitor = kind === 'monitor';
      const makeCondition = () => (isMonitor
        ? { field: 'change_pct', operator: 'between', value: '2', value2: '6' }
        : { field: 'market_cap', operator: 'between', value: '50', value2: '5000' });
      const [name, setName] = useState(rule?.name || (isMonitor ? '新监控规则' : '新股票池规则'));
      const [enabled, setEnabled] = useState(rule ? rule.enabled !== false : true);
      const [level, setLevel] = useState(rule?.level || 1);
      const [windowStart, setWindowStart] = useState(rule?.window?.start || view.settings.startTime);
      const [windowEnd, setWindowEnd] = useState(rule?.window?.end || view.settings.endTime);
      const [note, setNote] = useState(rule?.note || '');
      const [conditions, setConditions] = useState(() => (rule?.conditions?.length
        ? rule.conditions.map((condition) => ({
            field: condition.field,
            operator: condition.operator,
            value: String(condition.value),
            value2: condition.value2 != null ? String(condition.value2) : '',
          }))
        : [makeCondition()]));
      const [error, setError] = useState(null);
      const [saving, setSaving] = useState(false);

      const update = (index, patch) => {
        setConditions((current) => current.map((condition, position) => (
          position === index ? { ...condition, ...patch } : condition
        )));
      };
      const submit = async () => {
        setError(null);
        if (!name.trim()) {
          setError('规则名称不能为空');
          return;
        }
        for (const condition of conditions) {
          const field = fieldMeta(view, condition.field);
          if (condition.value === '' || !Number.isFinite(Number(condition.value))) {
            setError(`请填写「${field.label}」的数值`);
            return;
          }
          if (condition.operator === 'between') {
            if (condition.value2 === '' || !Number.isFinite(Number(condition.value2))) {
              setError(`请填写「${field.label}」的区间结束值`);
              return;
            }
            if (Number(condition.value) > Number(condition.value2)) {
              setError(`「${field.label}」区间起始值不能大于结束值`);
              return;
            }
          }
        }
        if (isMonitor && windowStart >= windowEnd) {
          setError('监控开始时间必须早于结束时间');
          return;
        }
        setSaving(true);
        try {
          await act(isMonitor ? 'save_monitor_rule' : 'save_pool_rule', {
            rule: {
              id: rule?.id,
              name: name.trim(),
              enabled,
              level: isMonitor ? Number(level) : undefined,
              window: isMonitor ? { start: windowStart, end: windowEnd } : undefined,
              note: note.trim(),
              conditions: conditions.map((condition) => ({
                field: condition.field,
                operator: condition.operator,
                value: Number(condition.value),
                ...(condition.operator === 'between' ? { value2: Number(condition.value2) } : {}),
              })),
            },
          }, { toast: '规则已保存并立即生效' });
          close();
        } catch (actionError) {
          setError(actionError.message);
        } finally {
          setSaving(false);
        }
      };

      return h(
        Modal,
        {
          title: rule ? '编辑规则' : isMonitor ? '新建监控规则' : '新建股票池规则',
          desc: '规则内条件为 AND，多条规则之间为 OR。保存后立即重新计算监控池。',
          wide: true,
          onClose: close,
          footer: h(
            React.Fragment,
            null,
            h(Button, { variant: 'secondary', size: 'sm', onClick: close, disabled: saving }, '取消'),
            h(Button, { variant: 'primary', size: 'sm', icon: 'check', onClick: () => void submit(), disabled: saving }, saving ? '保存中…' : '保存规则'),
          ),
        },
        h(
          'div',
          { className: 'asb-rule-form' },
          h(
            'div',
            { className: 'asb-rule-form-row' },
            h(Field, { label: '规则名称' },
              h('input', {
                className: 'asb-input',
                value: name,
                onChange: (event) => setName(event.target.value),
                maxLength: 40,
                placeholder: isMonitor ? '例如：盘中放量上攻' : '例如：高股息价值池',
              })),
            h(
              'div',
              { className: 'asb-rule-form-enabled' },
              h('span', { className: 'asb-field-label' }, '启用'),
              h(Switch, { checked: enabled, onChange: () => setEnabled((value) => !value), label: '启用规则' }),
            ),
          ),
          isMonitor ? h(
            'div',
            { className: 'asb-rule-form-row is-three' },
            h(Field, { label: '触发级别' },
              h('select', {
                className: 'asb-select',
                value: String(level),
                onChange: (event) => setLevel(Number(event.target.value)),
              }, (view.levels || []).map((item) => h('option', { key: item.value, value: String(item.value) }, item.label)))),
            h(Field, { label: '生效时段', hint: '仅在全局监控时段内生效' },
              h(
                'div',
                { className: 'asb-inline' },
                h('input', { type: 'time', className: 'asb-input', value: windowStart, onChange: (event) => setWindowStart(event.target.value) }),
                h('span', { className: 'asb-setting-sep' }, '至'),
                h('input', { type: 'time', className: 'asb-input', value: windowEnd, onChange: (event) => setWindowEnd(event.target.value) }),
              )),
          ) : h(
            'div',
            { className: 'asb-rule-form-hint' },
            h(Icon, { name: 'info', size: 13 }),
            '股票池规则只影响自动筛选的股票，人工添加不受限制；人工排除优先级最高。',
          ),
          h(
            'div',
            { className: 'asb-condition-editor-head' },
            h('span', { className: 'asb-field-label' }, '条件（全部满足）'),
            h(Button, {
              variant: 'secondary',
              size: 'sm',
              icon: 'plus',
              onClick: () => setConditions((current) => [...current, makeCondition()]),
              disabled: conditions.length >= 8,
            }, '添加条件'),
          ),
          h(
            'div',
            { className: 'asb-condition-editor' },
            conditions.map((condition, index) => {
              const operator = operatorMeta(view, condition.operator);
              const currentField = fieldMeta(view, condition.field);
              return h(
                'div',
                { key: index, className: 'asb-condition-edit-row' },
                h(
                  'select',
                  {
                    className: 'asb-select',
                    value: condition.field,
                    onChange: (event) => update(index, { field: event.target.value }),
                    'aria-label': '字段',
                  },
                  (view.fieldGroups || []).map((group) => h(
                    'optgroup',
                    { key: group.id, label: group.label },
                    (view.fields || []).filter((field) => field.group === group.id).map((field) => h(
                      'option',
                      { key: field.id, value: field.id },
                      field.label,
                    )),
                  )),
                ),
                h(
                  'select',
                  {
                    className: 'asb-select',
                    value: condition.operator,
                    onChange: (event) => update(index, { operator: event.target.value }),
                    'aria-label': '运算符',
                  },
                  (view.operators || []).map((item) => h('option', { key: item.id, value: item.id }, item.label)),
                ),
                h(
                  'div',
                  { className: 'asb-condition-values' },
                  h('input', {
                    className: 'asb-input',
                    type: 'number',
                    step: 'any',
                    value: condition.value,
                    onChange: (event) => update(index, { value: event.target.value }),
                    'aria-label': `${currentField.label} 数值`,
                  }),
                  operator.needsSecondValue
                    ? h(React.Fragment, null,
                        h('span', { className: 'asb-setting-sep' }, '至'),
                        h('input', {
                          className: 'asb-input',
                          type: 'number',
                          step: 'any',
                          value: condition.value2,
                          onChange: (event) => update(index, { value2: event.target.value }),
                          'aria-label': `${currentField.label} 区间结束值`,
                        }))
                    : null,
                  h('span', { className: 'asb-condition-unit' }, currentField.unit),
                ),
                h(IconButton, {
                  icon: 'trash',
                  title: '删除条件',
                  className: 'is-danger',
                  disabled: conditions.length <= 1,
                  onClick: () => setConditions((current) => current.filter((_, position) => position !== index)),
                }),
              );
            }),
          ),
          h(Field, { label: '规则说明', hint: '可选，展示在规则卡片上，帮助审计。' },
            h('input', {
              className: 'asb-input',
              value: note,
              onChange: (event) => setNote(event.target.value),
              maxLength: 120,
              placeholder: '这条规则要捕捉什么场景？',
            })),
          error ? h('div', { className: 'asb-form-error' }, h(Icon, { name: 'alert', size: 13 }), error) : null,
        ),
      );
    }

    function MarketSyncModal(props) {
      const { view, act, close, push } = props;
      const [preview, setPreview] = useState(null);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState(null);
      const [maxAdd, setMaxAdd] = useState(60);
      const [importing, setImporting] = useState(false);

      const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        setPreview(null);
        if (view.provider?.mode === 'mock') {
          setError('当前为 Mock 行情，请先在「系统设置 → 行情数据源」切换为东方财富。');
          setLoading(false);
          return;
        }
        try {
          const response = await act('sync_market', { preview: true, maxAdd: 60 });
          setPreview(response.result);
        } catch (syncError) {
          setError(syncError.message);
        } finally {
          setLoading(false);
        }
      }, [act, view.provider?.mode]);

      useEffect(() => {
        void load();
      }, [load]);

      const matched = preview?.matchedNew || 0;
      const willAdd = Math.min(maxAdd, matched);

      const importNow = async () => {
        setImporting(true);
        try {
          const response = await act('sync_market', { maxAdd });
          const summary = response.result || {};
          push(
            `全市场同步完成：新增 ${summary.added || 0} 只，更新 ${summary.updated || 0} 只${summary.capped ? '（受导入上限限制）' : ''}`,
            'success',
          );
          close();
        } catch {
          // act already reported the failure.
        } finally {
          setImporting(false);
        }
      };

      return h(
        Modal,
        {
          title: '从A股市场同步股票池',
          desc: '拉取全市场快照，用当前启用的股票池规则逐只判定；只新增符合规则的股票，不覆盖人工添加与人工排除。',
          wide: true,
          onClose: close,
          footer: h(
            React.Fragment,
            null,
            h(Button, { variant: 'secondary', size: 'sm', onClick: close, disabled: importing }, '取消'),
            h(Button, {
              variant: 'primary',
              size: 'sm',
              icon: 'database',
              onClick: () => void importNow(),
              disabled: loading || Boolean(error) || importing || willAdd === 0,
            }, importing ? '导入中…' : `导入 ${willAdd} 只`),
          ),
        },
        loading
          ? h(
              'div',
              { className: 'asb-sync-loading' },
              h(Icon, { name: 'database', size: 21 }),
              h('div', null, '正在扫描全市场 A 股…'),
              h('span', null, '约 5,500 只股票，首次扫描需要几秒；结果会缓存。'),
            )
          : error
            ? h(
                'div',
                { className: 'asb-sync-error' },
                h(Icon, { name: 'alert', size: 18 }),
                h('div', null, h('strong', null, '同步失败'), h('p', null, error)),
                h(Button, { variant: 'secondary', size: 'sm', icon: 'refresh', onClick: () => void load() }, '重试'),
              )
            : h(
                React.Fragment,
                null,
                h(
                  'div',
                  { className: 'asb-sync-stats' },
                  [
                    ['全市场', preview.total, '只 A 股'],
                    ['规则匹配', preview.matchedNew, '只可新增'],
                    ['已在池', preview.matchedExisting, '只已满足'],
                    ['数据日期', preview.tradeDate, preview.failedPages ? '部分分页失败' : '估值快照'],
                  ].map(([label, value, hint]) => h(
                    'div',
                    { key: label, className: 'asb-sync-stat' },
                    h('span', null, label),
                    h('strong', null, value),
                    h('small', null, hint),
                  )),
                ),
                h(
                  'div',
                  { className: 'asb-sync-rules' },
                  h(Icon, { name: 'sliders', size: 13 }),
                  h('span', null, `当前规则：${(preview.ruleNames || []).join(' / ') || '未命名规则'}`),
                ),
                preview.failedPages > 0
                  ? h('div', { className: 'asb-sync-warning' }, h(Icon, { name: 'alert', size: 12 }), '部分分页未取到，结果可能不完整，可稍后重试。')
                  : null,
                !preview.dividendDataAvailable
                  ? h('div', { className: 'asb-sync-warning' }, h(Icon, { name: 'alert', size: 12 }), '股息率数据未取到；涉及股息率的规则可能无法匹配。')
                  : null,
                h(
                  'div',
                  { className: 'asb-sync-limit' },
                  h('span', null, '本次最多导入'),
                  h(
                    'select',
                    {
                      className: 'asb-select asb-select-sm',
                      value: String(maxAdd),
                      onChange: (event) => setMaxAdd(Number(event.target.value)),
                      'aria-label': '本次最多导入数量',
                    },
                    [20, 40, 60, 100, 200].map((value) => h('option', { key: value, value: String(value) }, `${value} 只`)),
                  ),
                  h('span', { className: 'asb-sync-limit-note' },
                    matched > maxAdd
                      ? `规则匹配 ${matched} 只，超出的 ${matched - maxAdd} 只本次不导入，可调高上限后再次同步。`
                      : '未超过上限。'),
                ),
                h(
                  'div',
                  { className: 'asb-sync-list' },
                  (preview.candidates || []).length === 0
                    ? h('div', { className: 'asb-sync-empty' }, '没有发现新的符合条件股票；可检查股票池规则或稍后刷新。')
                    : h(
                        React.Fragment,
                        null,
                        h(
                          'div',
                          { className: 'asb-sync-row is-head' },
                          h('span', null, '代码 / 名称'),
                          h('span', null, '行业'),
                          h('span', { className: 'num' }, '市值'),
                          h('span', { className: 'num' }, '股息率'),
                          h('span', { className: 'num' }, 'PE'),
                          h('span', { className: 'num' }, '涨幅'),
                        ),
                        (preview.candidates || []).slice(0, 10).map((entry) => h(
                          'div',
                          { key: entry.code, className: 'asb-sync-row' },
                          h('span', { className: 'asb-sync-name' }, h('strong', null, entry.name), h('small', null, entry.code)),
                          h('span', { className: 'asb-sync-industry' }, entry.industry),
                          h('span', { className: 'num' }, fmtCap(entry.marketCap)),
                          h('span', { className: 'num' }, `${fmt(entry.dividendYield)}%`),
                          h('span', { className: 'num' }, fmt(entry.peTtm, 1)),
                          h('span', { className: `num is-${toneOf(entry.changePct)}` }, fmtPct(entry.changePct)),
                        )),
                      ),
                ),
                h(
                  'div',
                  { className: 'asb-sync-foot' },
                  h('span', null, `数据源：${view.provider?.label || view.provider?.name || '东方财富'} · 快照 ${preview.tradeDate || '—'}`),
                  h('span', null, '人工排除与已删除股票不会被自动重新加入。'),
                ),
              ),
      );
    }

    function ProviderDocsModal(props) {
      const { close } = props;
      return h(
        Modal,
        {
          title: 'StockDataProvider 接口',
          desc: '业务层只依赖这四个方法。实现真实供应商后，在 createProvider() 注册并修改 settings.provider 即可。',
          wide: true,
          onClose: close,
          footer: h(Button, { variant: 'primary', size: 'sm', onClick: close }, '了解'),
        },
        h(
          'pre',
          { className: 'asb-code-block' },
          `export class StockDataProvider {
  /** 实时行情：价格、涨跌幅、量比、成交额、换手率 */
  async get_realtime_quote(code, context) { ... }

  /** 基本面：名称、行业、板块、市值、PE、PB、股息率、ROE */
  async get_stock_basic(code) { ... }

  /** 历史行情：用于分时/日线/技术指标扩展 */
  async get_historical_quotes(code, range) { ... }

  /** 涨跌停统计：近5日 / 近1月 / 近3月 / 近1年 */
  async get_limit_statistics(code) { ... }
}`,
        ),
        h(
          'ul',
          { className: 'asb-docs-list' },
          h('li', null, 'Provider 返回归一化字段，Rule Engine 不感知供应商差异。'),
          h('li', null, '真实接入时请在 Host 侧完成鉴权、限流、重试与缓存，禁止把密钥下发到浏览器。'),
          h('li', null, '停牌、退市、新股上市与涨跌停价格异常，应由 Provider 标记或由监控层跳过并记录错误。'),
          h('li', null, '交易日历、午间休市与行情延迟容忍度已在 market.js / settings 中预留。'),
        ),
      );
    }

    function ModalHost(props) {
      const { modal, view, act, push, close, onOpenStock, onRequestExclude, onRequestDelete } = props;
      if (!modal) return null;
      if (modal.type === 'confirm') return h(ConfirmModal, { modal, close });
      if (modal.type === 'add') return h(AddStockModal, { view, act, close, push });
      if (modal.type === 'import') return h(ImportModal, { act, close, push });
      if (modal.type === 'export') return h(ExportModal, { view, close, push });
      if (modal.type === 'sync') return h(MarketSyncModal, { view, act, close, push });
      if (modal.type === 'tags') return h(TagsModal, { stock: modal.stock, act, close, onDone: modal.onDone });
      if (modal.type === 'docs') return h(ProviderDocsModal, { close });
      if (modal.type === 'rule') {
        return h(RuleModal, {
          key: `${modal.kind}:${modal.rule?.id || 'new'}`,
          kind: modal.kind,
          rule: modal.rule,
          view,
          act,
          close,
          push,
        });
      }
      return null;
    }


    // ---------------------------------------------------------------- app

    function App() {
      const [view, setView] = useState(null);
      const [error, setError] = useState(null);
      const [loading, setLoading] = useState(true);
      const [active, setActive] = useState(() => {
        try {
          const saved = localStorage.getItem('asb.nav');
          return NAV_ITEMS.some((item) => item.id === saved) ? saved : 'overview';
        } catch {
          return 'overview';
        }
      });
      const [drawer, setDrawer] = useState(null);
      const [modal, setModal] = useState(null);
      const [busy, setBusy] = useState(false);
      const { toasts, push } = useToasts();
      const viewRef = useRef(null);
      const inFlight = useRef(false);
      const seenEvents = useRef(null);

      const load = useCallback(async (silent = false) => {
        if (inFlight.current) return;
        inFlight.current = true;
        try {
          const payload = await fetchState();
          viewRef.current = payload.view;
          setView(payload.view);
          setError(null);
        } catch (loadError) {
          if (!silent || !viewRef.current) setError(loadError.message);
        } finally {
          inFlight.current = false;
          setLoading(false);
        }
      }, []);

      useEffect(() => {
        void load();
        const timer = setInterval(() => {
          if (!document.hidden) void load(true);
        }, 6000);
        const onVisibility = () => {
          if (!document.hidden) void load(true);
        };
        const onCloudRefresh = () => {
          void load(true);
        };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('ashare:refresh', onCloudRefresh);
        return () => {
          clearInterval(timer);
          document.removeEventListener('visibilitychange', onVisibility);
          window.removeEventListener('ashare:refresh', onCloudRefresh);
        };
      }, [load]);

      useEffect(() => {
        if (!view) return;
        const ids = new Set(view.events.map((event) => event.id));
        if (seenEvents.current === null) {
          seenEvents.current = ids;
          return;
        }
        const fresh = view.events.filter((event) => !seenEvents.current.has(event.id));
        seenEvents.current = ids;
        if (fresh.length === 0) return;
        const first = fresh[0];
        if (view.settings.inAppNotify !== false) {
          push(`新播报 · ${first.name} ${fmtPct(first.changePct)} · ${first.ruleName}`, 'success');
        }
        if (view.settings.desktopNotify && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification('A股智能播报', {
              body: `${first.name}（${first.code}）${fmtPct(first.changePct)}，触发「${first.ruleName}」。`,
            });
          } catch {
            // Notification is best-effort; the in-app toast is separate.
          }
        }
      }, [view, push]);

      const act = useCallback(async (type, payload = {}, options = {}) => {
        try {
          const response = await postAction(type, payload);
          if (response.view) {
            viewRef.current = response.view;
            setView(response.view);
          }
          if (options.toast) push(options.toast, 'success');
          return response;
        } catch (actionError) {
          push(actionError.message, 'error');
          throw actionError;
        }
      }, [push]);

      const navigate = useCallback((id) => {
        setActive(id);
        try {
          localStorage.setItem('asb.nav', id);
        } catch {
          // Navigation persistence is optional.
        }
      }, []);

      const openStock = useCallback((code, eventId = null) => {
        setDrawer({ code, eventId });
        if (eventId) {
          void postAction('mark_read', { ids: [eventId] }).then((response) => {
            if (response.view) {
              viewRef.current = response.view;
              setView(response.view);
            }
          }).catch(() => {});
        }
      }, []);

      const closeDrawer = useCallback(() => setDrawer(null), []);

      const toggleMonitor = useCallback(async () => {
        if (!viewRef.current) return;
        const next = !viewRef.current.settings.monitorEnabled;
        try {
          await act('save_settings', { settings: { monitorEnabled: next } });
          push(next ? '实时监控已开启' : '实时监控已暂停', next ? 'success' : 'info');
        } catch {
          // act already reported the failure.
        }
      }, [act, push]);

      const runDemo = useCallback(async () => {
        setBusy(true);
        try {
          const response = await act('tick_demo');
          const result = response.result || {};
          if (result.created > 0) {
            push(`推演完成：新增 ${result.created} 条播报`, 'success');
          } else {
            push(`推演完成：本轮无新播报（去重跳过 ${result.suppressed || 0} 条）`, 'info');
          }
        } catch {
          // act already reported the failure.
        } finally {
          setBusy(false);
        }
      }, [act, push]);

      const runReviewNow = useCallback(async (targetDate) => {
        if (busy) return;
        setBusy(true);
        try {
          const response = await act('run_review', targetDate ? { targetDate } : {});
          const review = response.result || {};
          push(
            `复盘完成：${review.upCount || 0}/${review.totalStocks || 0} 只上涨，占比 ${fmt(review.advanceRatio, 2)}%`,
            'success',
          );
        } catch {
          // act already reported the failure.
        } finally {
          setBusy(false);
        }
      }, [act, push, busy]);

      const markAllRead = useCallback(async () => {
        try {
          await act('mark_all_read', {}, { toast: '全部消息已标记为已读' });
        } catch {
          // act already reported the failure.
        }
      }, [act]);

      const requestExclude = useCallback((stock) => {
        setModal({
          type: 'confirm',
          title: '加入人工排除名单？',
          desc: `${stock.name}（${stock.code}）将立即退出监控池，且任何自动筛选规则都不能覆盖人工排除。`,
          confirmLabel: '加入排除',
          tone: 'danger',
          onConfirm: async () => {
            await act('exclude_stock', { code: stock.code, reason: '人工排除' }, { toast: `已将 ${stock.name} 加入排除名单` });
          },
        });
      }, [act]);

      const requestDelete = useCallback((stock) => {
        setModal({
          type: 'confirm',
          title: '删除股票？',
          desc: `${stock.name}（${stock.code}）将从股票池软删除，可从“已删除”状态恢复。`,
          confirmLabel: '删除',
          tone: 'danger',
          onConfirm: async () => {
            await act('delete_stock', { code: stock.code }, { toast: `已删除 ${stock.name}` });
          },
        });
      }, [act]);

      const closeModal = useCallback(() => setModal(null), []);

      if (loading && !view) {
        return h(
          'div',
          { className: 'asb-root asb-boot' },
          h('style', null, STYLE),
          h('div', { className: 'asb-boot-card' },
            h('div', { className: 'asb-boot-mark' }, h(Icon, { name: 'radio', size: 22 })),
            h('div', { className: 'asb-boot-title' }, '正在连接 A股智能播报…'),
            h('div', { className: 'asb-boot-desc' }, '读取云端股票池与监控状态'),
          ),
        );
      }

      if (!view) {
        return h(
          'div',
          { className: 'asb-root asb-boot' },
          h('style', null, STYLE),
          h('div', { className: 'asb-boot-card' },
            h('div', { className: 'asb-boot-mark is-error' }, h(Icon, { name: 'alert', size: 22 })),
            h('div', { className: 'asb-boot-title' }, '无法连接播报服务'),
            h('div', { className: 'asb-boot-desc' }, error || '请确认 Supabase 配置正确，或本地 API 已启动，然后刷新页面重试。'),
            h(Button, { variant: 'primary', size: 'sm', icon: 'refresh', onClick: () => void load() }, '重试'),
          ),
        );
      }

      const content = active === 'overview'
        ? h(OverviewPage, {
            view,
            busy,
            onNavigate: navigate,
            onOpenStock: openStock,
            onDemo: runDemo,
            onAction: act,
            onReview: runReviewNow,
            onAddStock: () => setModal({ type: 'add' }),
            onSync: () => setModal({ type: 'sync' }),
            onRequestExclude: requestExclude,
            onRequestDelete: requestDelete,
          })
        : active === 'pool'
          ? h(PoolPage, {
              view,
              onOpenStock: openStock,
              onAction: act,
              onAdd: () => setModal({ type: 'add' }),
              onImport: () => setModal({ type: 'import' }),
              onExport: () => setModal({ type: 'export' }),
              onSync: () => setModal({ type: 'sync' }),
              onRequestExclude: requestExclude,
              onRequestDelete: requestDelete,
            })
          : active === 'rules'
            ? h(RulesPage, {
                view,
                onAction: act,
                onNewRule: (kind) => setModal({ type: 'rule', kind, rule: null }),
                onEditRule: (kind, rule) => setModal({ type: 'rule', kind, rule }),
                onRequestDeleteRule: (kind, rule) => setModal({
                  type: 'confirm',
                  title: '删除规则？',
                  desc: `删除「${rule.name}」后，相关股票会立即重新计算监控状态。`,
                  confirmLabel: '删除规则',
                  tone: 'danger',
                  onConfirm: async () => {
                    await act('delete_rule', { kind, id: rule.id }, { toast: '规则已删除' });
                  },
                }),
              })
            : active === 'events'
              ? h(EventsPage, {
                  view,
                  onOpenStock: openStock,
                  onMarkAllRead: markAllRead,
                })
              : active === 'review'
                ? h(ReviewPage, {
                    view,
                    onReview: runReviewNow,
                    onOpenStock: openStock,
                    busy,
                  })
                : h(SettingsPage, {
                  view,
                  act,
                  push,
                  onDemo: runDemo,
                  busy,
                  onImport: () => setModal({ type: 'import' }),
                  onExport: () => setModal({ type: 'export' }),
                  onReset: () => setModal({
                    type: 'confirm',
                    title: '重置演示数据？',
                    desc: '股票池、规则、播报记录与设置都会恢复为内置演示数据；DeepSeek Key 不受影响。',
                    confirmLabel: '重置数据',
                    tone: 'danger',
                    onConfirm: async () => {
                      await act('reset_demo', {}, { toast: '演示数据已重置' });
                    },
                  }),
                  onShowDocs: () => setModal({ type: 'docs' }),
                });

      return h(
        'div',
        { className: 'asb-root' },
        h('style', null, STYLE),
        h(
          'div',
          { className: 'asb-shell' },
          h(Sidebar, { view, active, onNavigate: navigate }),
          h(
            'div',
            { className: 'asb-main' },
            h(Topbar, {
              view,
              active,
              busy,
              onToggleMonitor: toggleMonitor,
              onDemo: runDemo,
              onOpenStock: openStock,
              onMarkAllRead: markAllRead,
              onRefresh: () => void load(),
            }),
            error ? h(
              'div',
              { className: 'asb-connection-banner' },
              h(Icon, { name: 'alert', size: 14 }),
              h('span', null, `连接异常，正在显示上次数据：${error}`),
              h('button', { type: 'button', className: 'asb-link-btn', onClick: () => void load() }, '重试'),
            ) : null,
            h(
              'div',
              { className: 'asb-scroll' },
              h('div', { className: 'asb-page' }, content),
            ),
          ),
        ),
        h(StockDrawer, {
          drawer,
          view,
          act,
          push,
          onClose: closeDrawer,
          onOpenStock: openStock,
          onAction: act,
          onRequestExclude: requestExclude,
          onRequestDelete: requestDelete,
          onEditTags: (stock) => setModal({ type: 'tags', stock }),
        }),
        h(ModalHost, {
          modal,
          view,
          act,
          push,
          close: closeModal,
          onOpenStock: openStock,
          onRequestExclude: requestExclude,
          onRequestDelete: requestDelete,
        }),
        h(ToastHost, { toasts }),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        t = ctx.locale.bind('ashare-broadcast');
        ctx.effect(
          () => ctx.locale.register('ashare-broadcast', { zh, en }),
          'ashare-broadcast: locale',
        );
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'ashare-broadcast',
          order: 30,
          label: () => t('panel.title'),
        }, SidebarIcon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'ashare-broadcast',
        }, App));
      },
      __test: { App, OverviewPage, PoolPage, RulesPage, EventsPage, ReviewPage, SettingsPage, StockDrawer, ModalHost, IntradayChart },
    };

    function SidebarIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 20;
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
          style: { display: 'block', opacity: props.active ? 1 : 0.72 },
        },
        h('path', { d: 'M4 18.5V13M9 18.5V9M14 18.5v-4.5M19 18.5V5.5' }),
        h('path', { d: 'M3 20h18', opacity: 0.45 }),
        h('path', { d: 'M15.5 7.5a5.5 5.5 0 0 1 0 9' }),
        h('path', { d: 'M18 5.5a9 9 0 0 1 0 13', opacity: 0.5 }),
      );
    }
  },
});
