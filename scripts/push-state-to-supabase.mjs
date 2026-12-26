/**
 * One-shot migration: overwrite app_state.default with data/state.json.
 * Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.
 */
import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('需要 SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY');

const state = JSON.parse(await readFile(join(root, 'data', 'state.json'), 'utf8'));
state.settings = state.settings || {};
state.settings.provider = 'eastmoney';
state.settings.feishuEnabled = false;
state.settings.feishuNotifyEvents = false;
state.settings.feishuNotifyReviews = false;

const client = createClient(url, key, { auth: { persistSession: false } });
const { error } = await client.from('app_state').upsert({
  id: 'default',
  state,
  version: 1,
  updated_at: new Date().toISOString(),
}, { onConflict: 'id' });
if (error) throw error;
console.log(`[push-supabase] ${state.stocks.length} stocks -> app_state.default`);
