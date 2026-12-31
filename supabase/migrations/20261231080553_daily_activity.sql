-- 기존 사장님 신호 마이그레이션 다음에 한 번 적용한다.
-- 직원과 사장님 상세는 한국 시각 당일만 공개한다. 장기 보관은 역할별 건수뿐이다.
create schema if not exists larva_internal;
revoke all on schema larva_internal from public, anon, authenticated;

-- 구형 훅에서 별칭을 보내도 저장과 Realtime 송출 전에 가린다.
create or replace function larva_internal.mask_project()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.role <> 'owner' and new.project is not null
     and new.project !~ '^(gh|gl|lo)1_[0-9a-f]{32}$' then
    new.project := '비공개 프로젝트';
  end if;
  return new;
end;
$$;
revoke all on function larva_internal.mask_project() from public, anon, authenticated;

create or replace trigger mask_project before insert or update on public.events
for each row execute function larva_internal.mask_project();

update public.events set project = '비공개 프로젝트'
where project <> '비공개 프로젝트' and project !~ '^(gh|gl|lo)1_[0-9a-f]{32}$';

-- 기존 당일 조회 정책은 그대로 적용된다.
drop policy if exists owner_recent_only on public.events;

create table if not exists public.daily_activity (
  day date not null,
  role text not null check (role in ('owner','analyst','architect','designer','implementer','verifier','reviewer')),
  activity_count integer not null check (activity_count >= 0),
  guide_count integer not null check (guide_count between 0 and activity_count and (role = 'owner' or guide_count = 0)),
  primary key (day, role)
);
alter table public.daily_activity enable row level security;
revoke all on public.daily_activity from public, anon, authenticated;
grant select on public.daily_activity to anon, authenticated;
drop policy if exists completed_days on public.daily_activity;
create policy completed_days on public.daily_activity for select to anon, authenticated
  using (day < (select (now() at time zone 'Asia/Seoul')::date));

-- 집계·삭제는 한 트랜잭션이다. 실패하면 원본을 유지하고 다음 실행에서 빠진 날짜를 함께 처리한다.
create or replace function larva_internal.close_days()
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  cutoff constant timestamptz := public.larva_day_start();
  today constant date := (cutoff at time zone 'Asia/Seoul')::date;
  first_day date;
begin
  lock table public.events in share row exclusive mode;
  select coalesce(
    (select max(day) + 1 from public.daily_activity),
    (select (min(at) at time zone 'Asia/Seoul')::date from public.events where at < cutoff),
    today - 1
  ) into first_day;

  -- 활동이 없던 날도 일곱 줄을 기록해 아직 집계되지 않은 날과 구분한다.
  insert into public.daily_activity (day, role, activity_count, guide_count)
  with activity as (
    select (at at time zone 'Asia/Seoul')::date as day, role,
           count(distinct session) as n,
           count(distinct session) filter (where status = 'guide') as guides
    from public.events
    where at < cutoff and status in ('working', 'review', 'guide')
    group by 1, 2
  )
  select first_day + i, r.role, coalesce(a.n, 0), coalesce(a.guides, 0)
  from generate_series(0, today - first_day - 1) i
  cross join (values ('owner'),('analyst'),('architect'),('designer'),('implementer'),('verifier'),('reviewer')) r(role)
  left join activity a on a.day = first_day + i and a.role = r.role;

  -- 마감 뒤 수동 복원 등으로 뒤늦게 들어온 과거 원본은 집계 없이 삭제하지 않는다.
  delete from public.events
  where at >= (first_day::timestamp at time zone 'Asia/Seoul') and at < cutoff;
end;
$$;
revoke all on function larva_internal.close_days() from public, anon, authenticated;

-- 기존 삭제 작업을 제자리에서 바꾼다. 두 작업이 따로 실행되면 집계 전 삭제될 수 있다.
do $$
declare
  job bigint;
  runner text;
begin
  select jobid, username into strict job, runner from cron.job where jobname = 'larva-hq-purge';
  if runner <> current_user then
    raise exception 'Run this migration as the owner of the existing larva-hq-purge job';
  end if;
  perform cron.alter_job(job, schedule := '5 15 * * *',
    command := 'select larva_internal.close_days()', active := true);
end;
$$;
notify pgrst, 'reload schema';
