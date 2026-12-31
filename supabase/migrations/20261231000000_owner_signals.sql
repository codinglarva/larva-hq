-- 기존 직원의 허용 범위는 유지하고 사장님 신호에만 별도 형식을 허용한다.
alter table public.events
  drop constraint events_role_check,
  drop constraint events_status_check,
  add constraint events_actor_check check (
    (role in ('analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer')
      and status in ('working', 'review', 'waiting', 'done', 'idle', 'error'))
    or (role = 'owner' and status in ('working', 'guide', 'done')
      and project is null and session ~ '^[0-9a-f]{32}$')
  );

-- 직원은 종전처럼 오늘 기록을 읽는다. 사장님은 재연결에 필요한 최근 신호만 읽는다.
-- 기존 한국 시각 기준 당일 정책과 함께 적용하며 기존 매일 삭제 작업은 그대로 쓴다.
create policy "owner_recent_only" on public.events as restrictive
  for select to anon, authenticated
  using (role <> 'owner' or at >= now() - interval '15 minutes');
