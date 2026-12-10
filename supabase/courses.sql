-- 講座ごとの会員プラン（2026-12-08）。Supabase の SQL Editor で実行する。何度実行してもよい。
-- schema.sql と membership.sql のあとに実行する。
--
-- 講座：sdb（サテライトデータビジネス検定 対策講座）、marketer（衛星データビジネス活用講座）、analysis（衛星データ解析エンジニア講座）
-- ・契約（subscriptions）を「人×講座」で1行にする。今までの行は sdb の契約として残る
-- ・会員かどうかは講座ごとに判定する（is_member_of）。今までの is_member() は sdb の会員かどうかのまま
-- ・会員だけが読める原稿（course_files）も、講座ごとに見せる

-- 1. 契約の表に「講座」を足し、主キーを（人, 講座）にする
alter table public.subscriptions add column if not exists course text not null default 'sdb';
alter table public.subscriptions drop constraint if exists subscriptions_course_check;
alter table public.subscriptions add constraint subscriptions_course_check check (course in ('sdb', 'marketer', 'analysis', 'advisor'));   -- advisor は有料顧問チャット（advisor.sql）
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'subscriptions_pkey'
             and conrelid = 'public.subscriptions'::regclass and array_length(conkey, 1) = 1) then
    alter table public.subscriptions drop constraint subscriptions_pkey;
    alter table public.subscriptions add constraint subscriptions_pkey primary key (user_id, course);
  end if;
end $$;
-- 同じ人が複数の講座を契約すると、Stripe の顧客は同じになる。顧客の番号の重複を許す
alter table public.subscriptions drop constraint if exists subscriptions_stripe_customer_id_key;
create index if not exists subscriptions_customer_idx on public.subscriptions (stripe_customer_id);

-- 2. 講座ごとの会員の判定
create or replace function public.is_member_of(p_course text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and s.course = p_course
      and not s.paused
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now() - interval '2 days'))
        or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '7 days')
      )
  );
$$;
revoke execute on function public.is_member_of(text) from public, anon;
grant execute on function public.is_member_of(text) to authenticated;

-- 今までの判定は、検定対策講座（sdb）の会員かどうか
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_member_of('sdb');
$$;
revoke execute on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

-- 会員になっている講座の一覧（学習ページで、講座ごとの鍵の表示に使う）
create or replace function public.member_courses()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c), '{}') from unnest(array['sdb', 'marketer', 'analysis']) c where public.is_member_of(c);
$$;
revoke execute on function public.member_courses() from public, anon;
grant execute on function public.member_courses() to authenticated;

-- 3. 会員だけが読める原稿も講座ごとに。今までの原稿（ch03…ch11、mock1・2）は sdb
alter table public.course_files add column if not exists course text not null default 'sdb';
alter table public.course_files drop constraint if exists course_files_course_check;
alter table public.course_files add constraint course_files_course_check check (course in ('sdb', 'marketer', 'analysis'));
alter table public.course_files drop constraint if exists course_files_name_check;
alter table public.course_files add constraint course_files_name_check check (name ~ '^[a-z0-9-]+$');
drop policy if exists "会員だけが原稿を読む" on public.course_files;
create policy "会員だけが原稿を読む" on public.course_files for select to authenticated using ((select public.is_member_of(course)));
