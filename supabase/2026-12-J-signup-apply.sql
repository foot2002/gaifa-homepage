-- ============================================================
-- GAIFA J단계: 회원가입과 회원사 가입 신청을 한 번에
--  · 회원가입 유형: 회원사 임직원 / 회원사 가입 신청 / 일반 회원
--  · 일반 회원과 가입 신청자는 승인 없이 바로 일반 회원으로 가입
--    (회원사 임직원만 사무국이 소속을 확인할 때까지 '확인 대기')
--  · 본인 가입 신청 상태 보기, 일반 회원의 '회원사 임직원 확인 요청'
-- I단계 SQL을 실행한 뒤에 실행하세요. 여러 번 실행해도 안전합니다.
-- ============================================================

-- 1) 회원가입 때 계정 상태 정하기
create or replace function public.handle_site_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m   jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  req uuid;
begin
  if coalesce(m ->> 'site_signup', '') <> 'true' then
    return new;
  end if;
  begin
    req := nullif(m ->> 'member_id', '')::uuid;
  exception when others then
    req := null;
  end;
  if req is not null and not exists (
    select 1 from public.members where id = req and relation = 'member' and status = 'active' and is_public
  ) then
    req := null;
  end if;
  insert into public.profiles (id, email, name, phone, org_name, requested_member_id, consent, status)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    left(coalesce(nullif(btrim(m ->> 'name'), ''), split_part(coalesce(new.email, '회원'), '@', 1)), 60),
    left(nullif(btrim(m ->> 'phone'), ''), 40),
    left(nullif(btrim(m ->> 'org_name'), ''), 120),
    req,
    coalesce(m ->> 'consent', '') = 'true',
    case when req is not null then 'pending' else 'approved' end   -- 회원사 임직원만 확인 대기
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- 2) I단계에서 소속 없이 '승인 대기'로 남은 계정은 일반 회원으로
update public.profiles
set status = 'approved'
where status = 'pending' and requested_member_id is null and member_id is null;

-- 3) 내 회원사 가입 신청 상태 (사무국 메모는 보이지 않게 필요한 칸만)
create or replace function public.my_applications()
returns table (id uuid, created_at timestamptz, status text, org text, grade text, member_type text)
language sql stable security definer set search_path = public as $$
  select s.id, s.created_at, s.status, s.org, s.data ->> 'grade', coalesce(s.data ->> 'type', 'company')
  from public.submissions s
  where s.kind = 'membership' and s.user_id = auth.uid()
  order by s.created_at desc;
$$;

-- 4) 일반 회원이 나중에 '회원사 임직원' 소속 확인을 요청
create or replace function public.request_member_link(mid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다';
  end if;
  if not exists (select 1 from public.members where id = mid and relation = 'member' and status = 'active' and is_public) then
    raise exception '회원사 목록에 없는 회사입니다';
  end if;
  update public.profiles set requested_member_id = mid
  where id = auth.uid() and member_id is null and status <> 'suspended';
  return public.my_profile();
end $$;

revoke all on function public.my_applications() from public;
revoke all on function public.request_member_link(uuid) from public;
grant execute on function public.my_applications() to authenticated;
grant execute on function public.request_member_link(uuid) to authenticated;

-- 확인: 소속 없이 남은 '확인 대기' 계정 수 (0이어야 정상)
select count(*) as pending_without_company
from public.profiles where status = 'pending' and requested_member_id is null and member_id is null;
