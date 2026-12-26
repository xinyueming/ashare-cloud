import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import './global.css';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const LOCAL_MODE = import.meta.env.DEV ? !HAS_SUPABASE : false;
const supabase = HAS_SUPABASE ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
let legacyPromise = null;

async function loadLegacy() {
  if (legacyPromise) return legacyPromise;
  legacyPromise = new Promise((resolve, reject) => {
    window.__ModuleLoader__ = { load: (value) => resolve(value) };
    import('./legacy-client.js').catch(reject);
  }).then((definition) => {
    const moduleExports = definition.factory((id) => {
      if (id === 'react') return React;
      throw new Error(`Unsupported legacy client module: ${id}`);
    });
    const LegacyApp = moduleExports.__test?.App || moduleExports.App;
    if (!LegacyApp) throw new Error('旧版界面未导出 App');
    return LegacyApp;
  });
  return legacyPromise;
}

function cloudAdapter(client) {
  async function invoke(op, payload = {}) {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    const { data, error } = await client.functions.invoke('api', {
      body: { op, ...payload },
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (error) throw new Error(error.message || '云端函数调用失败');
    if (!data || data.ok === false) throw new Error(data?.error || '云端请求失败');
    return data;
  }
  return {
    fetchState: () => invoke('state'),
    fetchStock: (code) => invoke('stock', { code }),
    postAction: (type, payload = {}) => invoke('action', { type, payload }),
    health: () => invoke('health'),
  };
}

function LoginScreen({ client }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { error: authError } = await client.auth.signInWithPassword({ email, password });
    if (authError) setError(authError.message);
    setBusy(false);
  }
  return (
    <div style={styles.page}>
      <form onSubmit={submit} style={styles.card}>
        <div style={styles.mark}>A</div>
        <h1 style={styles.title}>A股智能播报</h1>
        <p style={styles.subtitle}>云端监控 · 规则判定 · 实时提醒</p>
        <label style={styles.label}>邮箱</label>
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          style={styles.input}
          autoComplete="email"
        />
        <label style={styles.label}>密码</label>
        <input
          type="password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          style={styles.input}
          autoComplete="current-password"
        />
        {error ? <div style={styles.error}>{error}</div> : null}
        <button type="submit" disabled={busy} style={styles.button}>
          {busy ? '登录中…' : '登录'}
        </button>
        <p style={styles.hint}>账号在 Supabase Dashboard → Authentication → Users 中创建。</p>
      </form>
    </div>
  );
}

function ConfigScreen() {
  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.mark}>A</div>
        <h1 style={styles.title}>欢迎使用 A股智能播报</h1>
        <p style={styles.subtitle}>
          尚未配置云端环境。请先在 Supabase 创建项目，配置 GitHub Pages 的
          `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`，或运行本地开发 API。
        </p>
      </div>
    </div>
  );
}

function Root() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(HAS_SUPABASE && !LOCAL_MODE);
  const [LegacyApp, setLegacyApp] = useState(null);
  const [bootError, setBootError] = useState('');

  useEffect(() => {
    if (!LOCAL_MODE) return undefined;
    loadLegacy().then((component) => setLegacyApp(() => component)).catch((error) => setBootError(error.message));
    return undefined;
  }, []);

  useEffect(() => {
    if (!supabase || LOCAL_MODE) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      setChecking(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !supabase || LOCAL_MODE) return undefined;
    window.__ASHARE_CLOUD_API__ = cloudAdapter(supabase);
    loadLegacy().then((component) => setLegacyApp(() => component)).catch((error) => setBootError(error.message));
    const channel = supabase
      .channel('ashare-signal')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_signal' }, () => {
        window.dispatchEvent(new Event('ashare:refresh'));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  if (bootError) {
    return <div style={styles.page}>界面加载失败：{bootError}</div>;
  }
  if (!HAS_SUPABASE && !LOCAL_MODE) return <ConfigScreen />;
  if (checking) return <div style={styles.page}>正在检查登录状态…</div>;
  if (HAS_SUPABASE && !LOCAL_MODE && !session) return <LoginScreen client={supabase} />;
  if (LegacyApp) return <LegacyApp />;
  return <div style={styles.page}>正在加载云端界面…</div>;
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error('[ashare] render failed:', error);
  }
  render() {
    if (this.state.error) {
      return <div style={styles.page}>界面渲染失败：{this.state.error.message}</div>;
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
createRoot(rootElement).render(<ErrorBoundary><Root /></ErrorBoundary>);

const styles = {
  page: {
    minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24,
    background: '#f6f8fc', color: '#101828',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
  },
  card: {
    width: 360, padding: 28, borderRadius: 14, background: '#fff',
    border: '1px solid #e4e9f2', boxShadow: '0 12px 36px rgba(15,23,42,.08)',
  },
  mark: {
    width: 40, height: 40, borderRadius: 10, display: 'grid', placeItems: 'center',
    color: '#fff', fontWeight: 700, background: 'linear-gradient(135deg,#3b82f6,#1d4ed8)',
  },
  title: { margin: '14px 0 4px', fontSize: 20 },
  subtitle: { margin: '0 0 20px', color: '#667085', fontSize: 12, lineHeight: 1.6 },
  label: { display: 'block', margin: '10px 0 4px', fontSize: 12, color: '#475467' },
  input: {
    width: '100%', boxSizing: 'border-box', padding: '9px 10px', borderRadius: 7,
    border: '1px solid #d0d5dd', fontSize: 13, outline: 'none',
  },
  button: {
    width: '100%', marginTop: 16, padding: '10px 12px', borderRadius: 7, border: 0,
    background: '#2563eb', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  error: { marginTop: 10, color: '#b42318', fontSize: 12 },
  hint: { marginTop: 14, color: '#98a2b3', fontSize: 11, lineHeight: 1.5 },
};
