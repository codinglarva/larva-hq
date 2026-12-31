-- 마이그레이션을 모두 적용한 격리된 로컬 DB 전용. psql -v ON_ERROR_STOP=1 -f supabase/tests/daily_activity.sql
begin;
set local timezone to 'UTC';
truncate public.events, public.daily_activity;
do $$
begin
  assert (select count(*) = 1 from cron.job where jobname = 'larva-hq-purge'
          and command = 'select larva_internal.close_days()' and schedule = '5 15 * * *' and active);
  assert not has_table_privilege('anon', 'public.daily_activity', 'insert,update,delete');
  assert not has_table_privilege('authenticated', 'public.daily_activity', 'insert,update,delete');
  assert not has_function_privilege('anon', 'larva_internal.close_days()', 'execute');
  assert (select count(*) = 4 from information_schema.columns
    where table_schema = 'public' and table_name = 'daily_activity');
end $$;

insert into public.events(at,session,role,status,project)
select public.larva_day_start() + lag, repeat(key,32), role, status, project from (values
  (interval '-72 hours','a','owner','working',null),
  (interval '-30 minutes','b','owner','guide',null),
  (interval '-30 minutes','b','owner','guide',null),
  (interval '-20 minutes','b','owner','done',null),
  (interval '-1 hour','c','owner','working',null),
  (interval '-1 hour','d','analyst','working','비공개 프로젝트'),
  (interval '-59 minutes','e','architect','working','old_alias'),
  (interval '-58 minutes','f','verifier','review',null),
  (interval '-57 minutes','f','verifier','waiting',null),
  (interval '-1 second','f','verifier','review',null),
  (interval '0','f','verifier','done','old_alias'),
  (interval '0','c','owner','done',null),
  (interval '0','d','owner','guide',null),
  (interval '0','a','analyst','working','gh1_' || repeat('a',32))
) as t(lag,key,role,status,project);
set local role anon;
do $$
begin
  assert (select count(*) = 4 from public.events);
  assert (select count(*) = 2 from public.events where role = 'owner' and project is null);
  assert (select project = '비공개 프로젝트' from public.events where role = 'verifier');
  assert (select project = 'gh1_' || repeat('a',32) from public.events where role = 'analyst');
end $$;
reset role;

-- 집계 도중 강제로 실패시킨 뒤 원본과 집계 테이블이 함께 복구되는지 본다.
alter table public.daily_activity add constraint force_error check (activity_count < 1);
do $$
begin
  begin
    perform larva_internal.close_days();
    raise exception 'expected failure';
  exception when check_violation then null;
  end;
  assert (select count(*) = 14 from public.events);
  assert (select count(*) = 0 from public.daily_activity);
end $$;
alter table public.daily_activity drop constraint force_error;
select larva_internal.close_days();
select larva_internal.close_days();
do $$ begin assert (select count(*) = 4 from public.events); end $$;
set local role anon;
do $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  assert (select count(*) = 21 from public.daily_activity);
  assert (select sum(activity_count) = 0 from public.daily_activity where day = today - 2);
  assert (select activity_count = 2 and guide_count = 1 from public.daily_activity where role = 'owner' and day = today - 1);
  assert (select sum(activity_count) = 3 from public.daily_activity where role <> 'owner' and day = today - 1);
  assert (select activity_count = 1 from public.daily_activity where role = 'verifier' and day = today - 1);
  assert (select sum(activity_count) = 6 from public.daily_activity);
end $$;
reset role;
-- 마감 후 복원된 과거 행을 재실행 때 무단 삭제하지 않는다.
insert into public.events(at,session,role,status) values (public.larva_day_start()-interval '1 second',repeat('d',32),'owner','done');
select larva_internal.close_days();
do $$ begin assert (select count(*) = 5 from public.events); end $$;
rollback;
