import { createClient } from 'npm:@supabase/supabase-js@2';

export function corsHeaders() {
  return {
    'access-control-allow-origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
}

export function sendJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(),
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export async function authenticate(request) {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const client = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_ANON_KEY'),
    { global: { headers: { Authorization: header } } },
  );
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user) return null;
  const allowlist = (Deno.env.get('ALLOWED_EMAILS') || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (allowlist.length > 0) {
    const email = String(data.user.email || '').toLowerCase();
    if (!allowlist.includes(email)) return null;
  }
  return data.user;
}
