import { createClient } from 'npm:@supabase/supabase-js@2';
import { createAShareService } from '../_shared/core/service.js';
import { createSupabaseStore } from '../_shared/supabase-store.js';
import { authenticate, corsHeaders, sendJson } from '../_shared/auth.js';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  if (request.method !== 'POST') return sendJson({ ok: false, error: 'method-not-allowed' }, 405);

  try {
    const user = await authenticate(request);
    if (!user) return sendJson({ ok: false, error: '未登录或无权访问' }, 401);

    const body = await request.json().catch(() => ({}));
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL'),
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    );
    const service = createAShareService({ store: createSupabaseStore(supabase) });
    const op = body.op;

    if (op === 'state') {
      return sendJson({ ok: true, view: await service.getView() });
    }
    if (op === 'stock') {
      const detail = await service.getStock(body.code);
      return detail
        ? sendJson({ ok: true, detail })
        : sendJson({ ok: false, error: '股票不存在' }, 404);
    }
    if (op === 'health') {
      return sendJson(await service.health());
    }
    if (op === 'action') {
      const result = await service.runAction({ type: body.type, payload: body.payload || {} });
      return sendJson(result, result.ok ? 200 : 400);
    }
    return sendJson({ ok: false, error: 'unknown-op' }, 400);
  } catch (error) {
    console.error('[api] failed:', error);
    const status = Number(error?.status) || 500;
    return sendJson({ ok: false, error: error?.message || '云端服务异常' }, status);
  }
});
