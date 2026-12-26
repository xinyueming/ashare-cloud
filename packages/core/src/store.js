/**
 * Cloud store shim.
 *
 * The hosted app persists the whole state document in Postgres; it does not
 * write API keys to disk. DeepSeek is configured through Supabase secrets.
 */
import { env } from './env.js';

export async function readApiKey() {
  return (env('DEEPSEEK_API_KEY', '') || '').trim() || null;
}

export async function writeApiKey() {
  throw new Error('云端模式请通过 Supabase Edge Function Secrets 配置 DEEPSEEK_API_KEY');
}

export async function clearApiKey() {
  throw new Error('云端模式请通过 Supabase Edge Function Secrets 移除 DEEPSEEK_API_KEY');
}
