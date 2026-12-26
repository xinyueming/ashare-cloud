-- Lightweight signal table for browser refreshes.
-- The full state document is service-role only; authenticated users may read
-- this one timestamp so Supabase Realtime can notify an open page that the
-- state changed. The page then calls the authenticated `api` function.

create table if not exists public.app_signal (
  id text primary key,
  updated_at timestamptz not null default now()
);

insert into public.app_signal (id) values ('default')
on conflict (id) do nothing;

alter table public.app_signal enable row level security;

drop policy if exists "authenticated can read app_signal" on public.app_signal;
create policy "authenticated can read app_signal"
  on public.app_signal for select
  to authenticated
  using (true);

grant select on public.app_signal to authenticated;
grant select, insert, update, delete on public.app_signal to service_role;

create or replace function public.touch_app_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.app_signal set updated_at = now() where id = 'default';
  return new;
end;
$$;

drop trigger if exists app_state_touch_signal on public.app_state;
create trigger app_state_touch_signal
after insert or update on public.app_state
for each row execute function public.touch_app_signal();

-- Supabase Realtime uses this publication.
alter publication supabase_realtime add table public.app_signal;
