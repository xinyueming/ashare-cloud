/**
 * Runtime environment access shared by Node (local API) and Deno
 * (Supabase Edge Functions).
 */
export function env(name, fallback = '') {
  try {
    if (typeof Deno !== 'undefined' && typeof Deno.env?.get === 'function') {
      return Deno.env.get(name) ?? fallback;
    }
  } catch {
    // Fall through to process.env.
  }
  if (typeof process !== 'undefined' && process.env && process.env[name] != null) {
    return process.env[name];
  }
  return fallback;
}
