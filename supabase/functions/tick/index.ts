import { createClient } from 'npm:@supabase/supabase-js@2';
import { createAShareService } from '../_shared/core/service.js';
import { createSupabaseStore } from '../_shared/supabase-store.js';
import { sendJson } from '../_shared/auth.js';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return sendJson({ ok: false, error: 'method-not-allowed' }, 405);

  const expected = Deno.env.get('CRON_SECRET') || '';
  const actual = request.headers.get('x-cron-secret') || '';
  if (!expected || actual !== expected) {
    return sendJson({ ok: false, error: 'forbidden' }, 401);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL'),
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    );
    const service = createAShareService({ store: createSupabaseStore(supabase) });

    if (body.job === 'sync') {
      const result = await service.runAction({
        type: 'sync_market',
        payload: { maxAdd: Number(body.maxAdd) || 60 },
      });
      return sendJson({ ok: result.ok, result: result.result || result.error || null });
    }

    const tick = await service.tickIfDue();
    const review = await service.tickReviewIfDue();
    await service.recoverPending().catch((error) => console.warn('[tick] pending recovery failed:', error.message));
    return sendJson({ ok: true, result: { monitor: tick, review } });
  } catch (error) {
    console.error('[tick] failed:', error);
    const status = Number(error?.status) || 500;
    return sendJson({ ok: false, error: error?.message || '定时任务失败' }, status);
  }
});
