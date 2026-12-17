-- QuestCube sharing. Independent from personal libraries. Apply as the project owner.
begin;
create schema if not exists qc_private;
revoke all on schema qc_private from public, anon, authenticated;
create table if not exists qc_private.members (
  uid uuid primary key references auth.users(id) on delete cascade,
  operator boolean not null default false, publisher boolean not null default false,
  vip_until timestamptz
);
create table if not exists qc_private.feeds (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  org text not null check(length(trim(org)) between 1 and 48),
  title text not null check(length(trim(title)) between 1 and 60),
  about text not null check(length(about)<=300),
  mode text not null check(mode in ('open','invite','paused')),
  invitation uuid not null unique default gen_random_uuid(),
  revision integer not null default 1, changed timestamptz not null default now(),
  jobs jsonb not null check(jsonb_typeof(jobs)='array' and jsonb_array_length(jobs)<=200 and octet_length(jobs::text)<=1048576)
);
create table if not exists qc_private.subs (
  feed uuid references qc_private.feeds(id) on delete cascade,
  uid uuid references auth.users(id) on delete cascade, seen integer not null default 0,
  primary key(feed,uid)
);
create index if not exists qc_subs_by_user on qc_private.subs(uid);
create table if not exists qc_private.passes (
  code_hash bytea primary key, kind text not null check(kind in ('publisher','vip')),
  created timestamptz not null default now(), redeemed timestamptz
);
create table if not exists qc_private.views (
  feed uuid references qc_private.feeds(id) on delete cascade,
  day date not null default current_date, hits bigint not null default 1, primary key(feed,day)
);
alter table qc_private.members enable row level security;
alter table qc_private.feeds enable row level security;
alter table qc_private.subs enable row level security;
alter table qc_private.passes enable row level security;
alter table qc_private.views enable row level security;
revoke all on qc_private.members,qc_private.feeds,qc_private.subs,qc_private.passes,qc_private.views from public,anon,authenticated;
create or replace function public.qc_hub(op text, args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $hub$
declare
  u uuid := auth.uid();
  m qc_private.members%rowtype;
  f qc_private.feeds%rowtype;
  target uuid := (args->>'id')::uuid;
  token uuid; benefit text; entry jsonb; result jsonb;
  today date := (now() at time zone 'Asia/Shanghai')::date;
begin
  if u is null then raise exception 'login_required'; end if;
  select * into m from qc_private.members where uid=u;
  if op='check' then
    return jsonb_build_object('publisher',coalesce(m.publisher,false),'operator',coalesce(m.operator,false),
      'vip',coalesce(m.vip_until>now(),false));
  end if;
  if op='list' then
    select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'org',a.org,'title',a.title,'about',a.about,
      'mode',a.mode,'own',a.owner=u,'subscribed',s.uid is not null,'unread',s.seen<a.revision,
      'revision',a.revision,'changed',a.changed,
      'count',(select count(*) from jsonb_array_elements(a.jobs) j where coalesce(nullif(j->>'until','')::date,today)>=today),
      'followers',case when a.owner=u then (select count(*) from qc_private.subs b where b.feed=a.id) end,
      'views',case when a.owner=u then (select coalesce(sum(v.hits),0) from qc_private.views v where v.feed=a.id and v.day>=today-6) end
    ) order by a.changed desc),'[]'::jsonb) into result
    from qc_private.feeds a left join qc_private.subs s on s.feed=a.id and s.uid=u
    where a.owner=u or a.mode='open' or (s.uid is not null and a.mode='invite');
    return jsonb_build_object('feeds',result,'operator',coalesce(m.operator,false),
      'publisher',coalesce(m.publisher,false),'vipUntil',m.vip_until,'vip',coalesce(m.vip_until>now(),false));
  elsif op='issue' and m.operator then
    token:=gen_random_uuid();
    insert into qc_private.passes(code_hash,kind) values(sha256(convert_to(token::text,'UTF8')),args->>'kind');
    return jsonb_build_object('code',token);
  elsif op='redeem' then
    update qc_private.passes set redeemed=now()
      where code_hash=sha256(convert_to(lower(trim(args->>'code')),'UTF8')) and redeemed is null
        and created>now()-interval '7 days' and kind=args->>'kind' returning kind into benefit;
    if not found then raise exception 'invalid_code'; end if;
    insert into qc_private.members(uid,publisher,vip_until)
      values(u, benefit='publisher',case when benefit='vip' then now()+interval '90 days' end)
      on conflict(uid) do update set publisher=qc_private.members.publisher or excluded.publisher,
        vip_until=case when benefit='vip' then greatest(qc_private.members.vip_until,now())+interval '90 days'
          else qc_private.members.vip_until end;
    return jsonb_build_object('kind',benefit);
  elsif op='publish' and m.publisher then
    if args->>'mode' is null or args->>'mode' not in ('open','invite','paused')
      or jsonb_typeof(args->'jobs') is distinct from 'array' then raise exception 'invalid_feed'; end if;
    if jsonb_array_length(args->'jobs') > 200 or octet_length((args->'jobs')::text)>1048576
      or jsonb_array_length(args->'jobs')<>(select count(distinct j->>'key') from jsonb_array_elements(args->'jobs') j)
      then raise exception 'invalid_feed'; end if;
    for entry in select value from jsonb_array_elements(args->'jobs') loop
      if jsonb_typeof(entry)<>'object' or coalesce(entry->>'key','') !~ '^[a-f0-9-]{36}$'
        or coalesce(length(trim(entry->>'title')),0)=0 or coalesce(length(trim(entry->>'company')),0)=0
        or exists(select 1 from jsonb_each(entry) kv where kv.key not in
          ('key','company','title','city','pay','field','skills','duties','experience','attendance','exam','application','until','date')
          or jsonb_typeof(kv.value)<>'string' or length(kv.value #>> '{}')>6000)
        then raise exception 'invalid_job'; end if;
      if coalesce(entry->>'until','')<>'' then
        if entry->>'until' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'invalid_job'; end if;
        perform (entry->>'until')::date;
      end if;
    end loop;
    if target is null then
      insert into qc_private.feeds(owner,org,title,about,mode,jobs) values
        (u,args->>'org',args->>'title',coalesce(args->>'about',''),args->>'mode',args->'jobs') returning * into f;
    else
      select * into f from qc_private.feeds where owner=u and id=target for update;
      if not found or f.revision is distinct from (args->>'revision')::int then raise exception 'stale_feed'; end if;
      if f.mode<>args->>'mode' and (f.mode='open' or args->>'mode'='open') then delete from qc_private.subs where feed=target; end if;
      update qc_private.feeds set org=args->>'org',title=args->>'title',about=coalesce(args->>'about',''),
        jobs=args->'jobs',mode=args->>'mode',changed=now(),revision=revision+1,
        invitation=case when mode<>args->>'mode' then gen_random_uuid() else invitation end
        where id=target and owner=u returning * into f;
    end if;
    return jsonb_build_object('id',f.id);
  elsif op='leave' then
    delete from qc_private.subs where uid=u and feed=target;
    return '{}'::jsonb;
  elsif op='join' then
    select * into f from qc_private.feeds where mode='invite' and invitation::text=lower(trim(args->>'code')) for share;
    if not found or u=f.owner then raise exception 'invalid_code'; end if;
    insert into qc_private.subs(feed,uid) values(f.id,u) on conflict do nothing;
    return jsonb_build_object('id',f.id);
  end if;
  if op='rotate' and m.publisher then
    update qc_private.feeds set invitation=gen_random_uuid(),revision=revision+1,changed=now()
      where owner=u and id=target and mode='invite' and revision=(args->>'revision')::integer;
    if not found then raise exception 'stale_feed'; end if;
    if args->>'remove'='yes' then delete from qc_private.subs where feed=target; end if;
    return '{}'::jsonb;
  end if;
  select * into f from qc_private.feeds where id=target for share;
  if not found then raise exception 'unavailable'; end if;
  if op='subscribe' and f.mode='open' and f.owner<>u then
    insert into qc_private.subs(feed,uid) values(f.id,u) on conflict do nothing;
    return '{}'::jsonb;
  elsif op='read' and (f.owner=u or f.mode='open' or (f.mode='invite' and exists(
    select 1 from qc_private.subs where feed=target and uid=u))) then
    if u<>f.owner then
      update qc_private.subs set seen=f.revision where uid=u and feed=target;
      insert into qc_private.views(feed,day) values(target,today)
        on conflict(feed,day) do update set hits=qc_private.views.hits+1;
    end if;
    select coalesce(jsonb_agg(j),'[]'::jsonb) into result from jsonb_array_elements(f.jobs) j
      where f.owner=u or coalesce(nullif(j->>'until','')::date,today)>=today;
    return jsonb_build_object('id',target,'org',f.org,'title',f.title,'about',f.about,
      'revision',f.revision,'mode',f.mode,'own',f.owner=u,'jobs',result,
      'subscribed',exists(select 1 from qc_private.subs where feed=target and uid=u),
      'code',case when f.owner=u and f.mode='invite' then f.invitation end);
  end if;
  raise exception 'unavailable';
end $hub$;
revoke all on function public.qc_hub(text,jsonb) from public,anon,authenticated;
grant execute on function public.qc_hub(text,jsonb) to authenticated;
commit;
