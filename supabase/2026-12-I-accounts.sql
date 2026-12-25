-- ============================================================
-- GAIFA I단계: 회원 로그인 · 회원사 전용 랩
--  · 사이트에서 회원가입 → 사무국이 관리자 화면에서 승인 → 랩 상세 열람
--  · 비회원: 랩 이름·단계·산업 분류만 / 승인된 회원사 계정: 상세 전부
--  · 회원사가 아닌 계정(수요기관 등)은 사무국이 허용한 랩만
--  · 랩 참여 신청은 로그인한 회원사만
-- Supabase SQL Editor에서 한 번 실행하세요. 여러 번 실행해도 안전합니다.
-- ============================================================

-- ------------------------------------------------------------
-- 0) 관리자 확인 강화: 이메일 + 계정 번호가 모두 맞아야 관리자
--    (회원가입이 열리면, 아직 계정이 없는 관리자 이메일로 누군가 먼저 가입해
--     권한을 얻는 일을 막기 위해서입니다)
-- ------------------------------------------------------------
alter table public.admins add column if not exists user_id uuid references auth.users(id) on delete set null;

update public.admins a set user_id = u.id
from auth.users u
where a.user_id is null and lower(u.email) = a.email;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins
    where user_id = auth.uid() and email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ------------------------------------------------------------
-- 1) 회원 계정 (사이트 회원가입)
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  email               text not null,
  name                text not null check (char_length(name) between 1 and 60),
  phone               text check (char_length(phone) <= 40),
  org_name            text check (char_length(org_name) <= 120),                    -- 가입할 때 적은 소속
  requested_member_id uuid references public.members(id) on delete set null,        -- 가입할 때 고른 회원사
  member_id           uuid references public.members(id) on delete set null,        -- 사무국이 확인한 소속 회원사
  status              text not null default 'pending'
                      check (status in ('pending', 'approved', 'rejected', 'suspended')),
  lab_ids             uuid[] not null default '{}',                                 -- 회원사가 아니어도 볼 수 있게 허용한 랩
  consent             boolean not null default false,
  admin_note          text check (char_length(admin_note) <= 2000),
  approved_at         timestamptz,
  approved_by         text
);
create index if not exists profiles_status_idx on public.profiles (status, created_at desc);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 사이트 회원가입 때만 계정 정보를 만듭니다 (대시보드에서 만든 관리자 계정은 건너뜀).
-- 어떤 값이 와도 가입 자체가 실패하지 않도록 값을 조심해서 읽습니다.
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
  insert into public.profiles (id, email, name, phone, org_name, requested_member_id, consent)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    left(coalesce(nullif(btrim(m ->> 'name'), ''), split_part(coalesce(new.email, '회원'), '@', 1)), 60),
    left(nullif(btrim(m ->> 'phone'), ''), 40),
    left(nullif(btrim(m ->> 'org_name'), ''), 120),
    req,
    coalesce(m ->> 'consent', '') = 'true'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_site_signup on auth.users;
create trigger on_site_signup after insert on auth.users
  for each row execute function public.handle_site_signup();

-- ------------------------------------------------------------
-- 2) 권한 확인 함수
-- ------------------------------------------------------------
-- 승인된 계정 + 소속 회원사가 '활동 중인 회원'(준회원·개인 회원 포함)
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p join public.members m on m.id = p.member_id
    where p.id = auth.uid() and p.status = 'approved' and m.status = 'active' and m.relation = 'member'
  );
$$;

-- 이 랩의 상세를 볼 수 있는가: 관리자 · 회원사 · 사무국이 이 랩을 허용한 승인 계정
create or replace function public.can_view_lab(lab uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_member() or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'approved' and lab = any (p.lab_ids)
  );
$$;

-- 로그인한 사람의 계정 상태 (사이트 상단·내 정보·랩 화면에서 씀)
create or replace function public.my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object(
        'id', p.id, 'email', p.email, 'name', p.name, 'phone', p.phone, 'org_name', p.org_name,
        'status', p.status, 'member_id', p.member_id, 'member_name', m.name,
        'requested_member_name', rm.name, 'lab_ids', to_jsonb(p.lab_ids),
        'is_member', public.is_member(), 'is_admin', public.is_admin(), 'created_at', p.created_at)
     from public.profiles p
     left join public.members m on m.id = p.member_id
     left join public.members rm on rm.id = p.requested_member_id
     where p.id = auth.uid()),
    case when auth.uid() is null then null
         else jsonb_build_object('status', null, 'is_member', false, 'is_admin', public.is_admin()) end
  );
$$;

-- 누구나 볼 수 있는 랩 목록: 이름·단계·산업 분류만
create or replace function public.lab_list()
returns table (id uuid, slug text, kind text, title text, stage smallint, industry text, sort_order int, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.slug, l.kind, l.title, l.stage, l.industry, l.sort_order, l.updated_at
  from public.lab_projects l
  where l.published
  order by l.sort_order asc, l.updated_at desc;
$$;

revoke all on function public.is_member() from public;
revoke all on function public.can_view_lab(uuid) from public;
revoke all on function public.my_profile() from public;
revoke all on function public.lab_list() from public;
grant execute on function public.is_member() to anon, authenticated;
grant execute on function public.can_view_lab(uuid) to anon, authenticated;
grant execute on function public.my_profile() to anon, authenticated;
grant execute on function public.lab_list() to anon, authenticated;

-- ------------------------------------------------------------
-- 3) 보안 규칙
-- ------------------------------------------------------------
-- 계정: 본인은 자기 것만 읽기, 고치기는 사무국(관리자)만
alter table public.profiles enable row level security;
drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles_admin" on public.profiles;
create policy "profiles_admin" on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, update, delete on public.profiles to authenticated;

-- 랩: 표 자체는 상세를 볼 수 있는 사람만. 비회원은 위 lab_list()로 이름·단계만 봅니다.
drop policy if exists "lab_projects_public" on public.lab_projects;
drop policy if exists "lab_projects_member" on public.lab_projects;
create policy "lab_projects_member" on public.lab_projects for select to authenticated
  using ((published and public.can_view_lab(id)) or public.is_admin());
revoke select on public.lab_projects from anon;

-- 접수: 누가 보냈는지(로그인한 경우) 기록하고, 랩 참여 신청은 회원사만
alter table public.submissions add column if not exists user_id uuid default auth.uid()
  references auth.users(id) on delete set null;
drop policy if exists "submissions_insert" on public.submissions;
create policy "submissions_insert" on public.submissions for insert to anon, authenticated
  with check (
    status = 'received' and consent = true and admin_note is null and reviewed_at is null and reviewed_by is null
    and (user_id is null or user_id = auth.uid())
    and (kind <> 'participation' or (project_id is not null and public.is_member()))
  );

-- ------------------------------------------------------------
-- 확인: 관리자 2명에 계정 번호가 채워졌는지 (has_account 가 모두 true 여야 정상)
-- ------------------------------------------------------------
select email, user_id is not null as has_account from public.admins order by email;

-- ------------------------------------------------------------
-- [나중에 관리자를 더 둘 때]
--  1) Supabase → Authentication → Users → Add user 로 계정을 먼저 만들고
--  2) 아래 한 줄의 이메일을 바꿔 실행하세요.
-- insert into public.admins (email, user_id)
--   select lower(email), id from auth.users where lower(email) = lower('새관리자@example.com')
--   on conflict (email) do update set user_id = excluded.user_id;
-- ------------------------------------------------------------
