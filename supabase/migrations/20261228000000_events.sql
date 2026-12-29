-- Larva HQ 실시간 기록. 누구나 읽을 수 있으므로 상태만 담고 오늘 것만 남긴다.

-- 오늘(한국 시각) 00:00
create function public.larva_day_start() returns timestamptz
language sql stable
set search_path = ''
as $$ select date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' $$;

create table public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  session text not null check (session ~ '^[0-9a-f]{16,64}$'),
  role text not null check (role in ('analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer')),
  status text not null check (status in ('working', 'review', 'waiting', 'done', 'idle', 'error')),
  project text check (project is null or (char_length(project) between 1 and 40 and project !~ '[/\\]'))
);

create index events_at_idx on public.events (at);

-- 공개 키는 오늘 기록을 읽기만 한다. 넣기는 ingest 함수(service_role)만 한다.
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select on public.events to anon, authenticated;
grant select, insert on public.events to service_role;

create policy "오늘 기록만 읽기" on public.events
  for select to anon, authenticated
  using (at >= public.larva_day_start());

alter publication supabase_realtime add table public.events;

-- 매일 00:05(한국 시각)에 어제까지의 기록을 지운다
create extension if not exists pg_cron;
select cron.schedule('larva-hq-purge', '5 15 * * *', $$delete from public.events where at < public.larva_day_start()$$);
