-- 業界別 衛星データ利活用レポート（個人版）の販売と閲覧（2026-12-08）。Supabase の SQL Editor で実行する。何度実行してもよい
-- courses.sql と advisor.sql のあとに実行する。
-- 個人版：月額2,400円（講座キー report。出ているレポートを全部読める）と1業界ずつの買い切り（report_purchases）は、2026-12-15 に新しい受付を終了。
-- いまは会員プラン（月額1,480円）に含む。前に買った人・契約中の人は今までどおり読める。price の列は前の買い切りの記録のために残す（新しい販売には使わない）
-- 法人版（社内公開可）は見積り（quotes）。レポートの本文は course_files に course='report'、name='report-<レポートの id>' で入れる

-- 1. 契約の表に report を足す
alter table public.subscriptions drop constraint if exists subscriptions_course_check;
alter table public.subscriptions add constraint subscriptions_course_check check (course in ('sdb', 'marketer', 'analysis', 'advisor', 'report'));

-- 2. レポートの一覧（だれでも読める。本文は入れない）
create table if not exists public.reports (
  id text primary key check (id ~ '^[a-z0-9-]{2,30}$'),
  title text not null,
  industry text not null,
  price integer not null default 40000 check (price > 0),
  ready boolean not null default false,          -- true で公開中（本文を読める）。買い切りの申し込みは 2026-12-15 に終了
  published_at date
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to anon, authenticated;
grant all on public.reports to service_role;
drop policy if exists "reports_read" on public.reports;
create policy "reports_read" on public.reports for select to anon, authenticated using (true);

-- 3. 買い切りの記録（Stripe の知らせを受けるプログラムが書く。本人は読むだけ）
create table if not exists public.report_purchases (
  user_id uuid not null references auth.users(id) on delete cascade,
  report_id text not null references public.reports(id),
  stripe_session text unique,
  paid_at timestamptz not null default now(),
  primary key (user_id, report_id)
);
alter table public.report_purchases enable row level security;
revoke all on public.report_purchases from anon, authenticated;
grant select on public.report_purchases to authenticated;
grant all on public.report_purchases to service_role;
drop policy if exists "report_purchases_self" on public.report_purchases;
create policy "report_purchases_self" on public.report_purchases for select to authenticated using (user_id = (select auth.uid()));

-- 3b. その業界で働く人が、名乗って全文を受け取る（2026-12-16 佐藤さん「必要な人は鉄道業界の人がダウンロードできるようにして」）
-- reports.free_industry に業界の名前が入っているレポートだけ。ログインした本人が、会社名と「その業界の仕事をしている」を入れて受け取る
alter table public.reports add column if not exists free_industry text;
update public.reports set free_industry = '鉄道' where id = 'transport';
create table if not exists public.report_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  report_id text not null references public.reports(id),
  company text not null check (length(company) between 1 and 120),
  dept text check (dept is null or length(dept) <= 120),
  created_at timestamptz not null default now(),
  primary key (user_id, report_id)
);
alter table public.report_requests enable row level security;
revoke all on public.report_requests from anon, authenticated;
grant select on public.report_requests to authenticated;
grant all on public.report_requests to service_role;
drop policy if exists "report_requests_self" on public.report_requests;
create policy "report_requests_self" on public.report_requests for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.report_request(p_report text, p_company text, p_dept text, p_agree boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then return 'login'; end if;
  if not coalesce(p_agree, false) then return 'agree'; end if;
  if coalesce(btrim(p_company), '') = '' then return 'company'; end if;
  if not exists (select 1 from public.reports r where r.id = p_report and r.ready and r.free_industry is not null) then return 'not_free'; end if;
  insert into public.report_requests (user_id, report_id, company, dept)
    values (u, p_report, left(btrim(p_company), 120), nullif(left(btrim(coalesce(p_dept, '')), 120), ''))
    on conflict (user_id, report_id) do update set company = excluded.company, dept = excluded.dept;
  return 'ok';
end $$;
revoke execute on function public.report_request(text, text, text, boolean) from public, anon;
grant execute on function public.report_request(text, text, text, boolean) to authenticated;

-- 4. 読めるかどうか：月額の会員か、そのレポートを買った人か、その業界の人として受け取った人
create or replace function public.can_read_report(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_member_of('report') or exists (
    select 1 from public.report_purchases p where p.user_id = (select auth.uid()) and 'report-' || p.report_id = p_name) or exists (
    select 1 from public.report_requests q where q.user_id = (select auth.uid()) and 'report-' || q.report_id = p_name);
$$;
revoke execute on function public.can_read_report(text) from public, anon;
grant execute on function public.can_read_report(text) to authenticated;

alter table public.course_files drop constraint if exists course_files_course_check;
alter table public.course_files add constraint course_files_course_check check (course in ('sdb', 'marketer', 'analysis', 'report'));
drop policy if exists "会員だけが原稿を読む" on public.course_files;
create policy "会員だけが原稿を読む" on public.course_files for select to authenticated
  using (case when course = 'report' then (select public.can_read_report(name)) else (select public.is_member_of(course)) end);

-- 5. 会員になっている講座の一覧に report を足す
create or replace function public.member_courses()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c), '{}') from unnest(array['sdb', 'marketer', 'analysis', 'report']) c where public.is_member_of(c);
$$;
revoke execute on function public.member_courses() from public, anon;
grant execute on function public.member_courses() to authenticated;
