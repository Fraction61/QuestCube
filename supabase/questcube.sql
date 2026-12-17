-- QuestCube v1. Run once in the SQL Editor of a dedicated Supabase project.
begin;
create table if not exists public.questcube_spaces (
  owner uuid primary key references auth.users(id) on delete cascade,
  version uuid not null,
  updated_at timestamptz not null default now(),
  payload text not null check (
    octet_length(payload) <= 8388608 and
    (jsonb_typeof(payload::jsonb -> 'cubes') = 'array'
     and jsonb_typeof(payload::jsonb -> 'jobs') = 'array'
     and jsonb_typeof(payload::jsonb -> 'trash') = 'array'
     and jsonb_typeof(payload::jsonb -> 'cfg') = 'object') is true
  )
);
alter table public.questcube_spaces enable row level security;
revoke all on public.questcube_spaces from public, anon, authenticated;
grant select, insert(owner, version, payload), update(version, payload)
  on public.questcube_spaces to authenticated;
drop policy if exists questcube_owner on public.questcube_spaces;
create policy questcube_owner on public.questcube_spaces for all to authenticated
  using ((select auth.uid()) = owner)
  with check ((select auth.uid()) = owner);

create or replace function public.questcube_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.version = old.version then
    raise exception 'New version required';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.questcube_revision() from public, anon, authenticated;
drop trigger if exists questcube_revision on public.questcube_spaces;
create trigger questcube_revision before update on public.questcube_spaces
  for each row execute function public.questcube_revision();
commit;
