-- Initial cloud schema.
-- The MVP stores the existing state document as one JSONB row. This keeps the
-- rule engine and UI 1:1 with the DSH plugin while keeping the long-term
-- migration path to normalized tables open.

create table if not exists public.app_state (
  id text primary key,
  state jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

-- No policies: authenticated users read/write only through the Edge Function
-- (service role), never directly through PostgREST.

create or replace function public.save_app_state(p_state jsonb, p_expected_version bigint)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  next_version bigint;
begin
  if p_expected_version = 0 then
    insert into public.app_state (id, state, version)
    values ('default', p_state, 1)
    on conflict (id) do nothing
    returning version into next_version;
    if next_version is null then
      raise exception 'state_conflict';
    end if;
    return next_version;
  end if;

  update public.app_state
     set state = p_state,
         version = version + 1,
         updated_at = now()
   where id = 'default'
     and version = p_expected_version
   returning version into next_version;

  if next_version is null then
    raise exception 'state_conflict';
  end if;
  return next_version;
end;
$$;

revoke all on function public.save_app_state(jsonb, bigint) from public, anon, authenticated;
grant execute on function public.save_app_state(jsonb, bigint) to service_role;

-- Edge Functions use the service role through PostgREST for state reads/writes.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.app_state to service_role;

comment on table public.app_state is
  'MVP single-user state document. RLS has no client policies; access is service-role only.';
