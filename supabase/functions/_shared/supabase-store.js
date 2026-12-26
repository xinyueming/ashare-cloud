/**
 * Postgres-backed state store for the single-user MVP.
 * The state document lives in public.app_state with optimistic versioning.
 */
export function createSupabaseStore(client) {
  let version = 0;

  return {
    async load() {
      const { data, error } = await client
        .from('app_state')
        .select('state, version')
        .eq('id', 'default')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        version = 0;
        return null;
      }
      version = Number(data.version) || 0;
      return data.state;
    },

    async save(state) {
      const { data, error } = await client.rpc('save_app_state', {
        p_state: state,
        p_expected_version: version,
      });
      if (error) {
        if (String(error.message || '').includes('state_conflict')) {
          throw Object.assign(new Error('云端状态已被另一请求更新，请重试'), { status: 409 });
        }
        throw error;
      }
      version = Number(data) || version + 1;
    },
  };
}
