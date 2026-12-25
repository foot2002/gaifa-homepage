-- ============================================================
-- GAIFA H단계: 첨부 파일
--  · 파일당 50MB (Supabase 무료 플랜의 최대)
--  · 한글(HWP·HWPX)·Word·Excel·PowerPoint·ZIP 허용
--  · 소식 글에 첨부 여러 개
-- Supabase SQL Editor에서 한 번 실행하세요. 여러 번 실행해도 안전합니다.
-- ============================================================

-- 1) 파일 저장소(media): 용량과 허용 형식
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml',
      'application/pdf',
      'application/x-hwp', 'application/haansofthwp', 'application/vnd.hancom.hwp',
      'application/vnd.hancom.hwpx', 'application/haansofthwpx', 'application/hwp+zip',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip', 'application/x-zip-compressed']
where id = 'media';

-- 2) 소식 글: 첨부 여러 개 (목록: [{url, name, size}])
alter table public.posts add column if not exists attachments jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'posts_attachments_is_array') then
    alter table public.posts add constraint posts_attachments_is_array check (jsonb_typeof(attachments) = 'array');
  end if;
end $$;

-- 예전 방식(첨부 1개)으로 저장된 글은 목록으로 옮겨 둡니다
update public.posts
set attachments = jsonb_build_array(jsonb_build_object('url', attachment_url, 'name', coalesce(attachment_name, '첨부 파일')))
where attachment_url is not null and attachments = '[]'::jsonb;

-- 3) '과제' → '랩' : 처음 넣어 둔 소식 글 요약
update public.posts set summary = '랩(LAB) 보드 공개' where summary = '리빙랩 실증 과제 보드 공개';

-- 확인 ①: 52428800 과 20 이 나오면 정상
select id, file_size_limit, array_length(allowed_mime_types, 1) as allowed_types
from storage.buckets where id = 'media';

-- 확인 ②: DB에 들어 있는 글 중 아직 '과제'가 들어간 것 (나오면 관리자 화면에서 고치세요. 없으면 빈 결과)
select '소식' as 메뉴, title as 제목 from public.posts where concat_ws(' ', title, summary, body) like '%과제%'
union all
select '랩(LAB)', title from public.lab_projects
  where concat_ws(' ', title, subtitle, org_display, summary, outcome, result, goals::text, related::text, updates::text) like '%과제%'
union all
select '성과 사례', title from public.cases where concat_ws(' ', title, detail, area) like '%과제%'
union all
select '회원사', name from public.members where concat_ws(' ', summary, headline, description, role, assoc_role) like '%과제%';
