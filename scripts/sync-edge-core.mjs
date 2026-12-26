import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const source = join(root, '..', 'packages', 'core', 'src');
const target = join(root, '..', 'supabase', 'functions', '_shared', 'core');

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
console.log('[sync-edge-core] copied core files to supabase/functions/_shared/core');
