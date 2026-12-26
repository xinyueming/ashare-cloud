/**
 * Copy the existing DSH plugin state into the local cloud project.
 * Usage: node scripts/import-dsh-state.mjs [path-to-state.json]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] || join(homedir(), '.dsh', 'plugin-data', 'ashare-broadcast', 'state.json');
const target = join(root, 'data', 'state.json');

const state = JSON.parse(await readFile(source, 'utf8'));
if (state.version !== 1 || !Array.isArray(state.stocks)) {
  throw new Error(`不支持的 DSH 状态格式: ${source}`);
}
state.settings = state.settings || {};
state.settings.provider = 'eastmoney';
state.settings.feishuEnabled = false;
state.settings.feishuNotifyEvents = false;
state.settings.feishuNotifyReviews = false;
await mkdir(dirname(target), { recursive: true });
await writeFile(target, JSON.stringify(state, null, 2), 'utf8');
console.log(`[import-dsh-state] ${state.stocks.length} stocks, ${state.events.length} events -> ${target}`);
