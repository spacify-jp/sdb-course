-- 会員だけが読める原稿と、会員かどうかの判定（Supabase の SQL Editor で実行する。何度実行してもよい）
-- ※ これを実行し直したときは、必ず続けて courses.sql も実行する（講座ごとの判定に戻すため）

-- 契約の状態に、一時停止と支払いの遅れを足す
alter table public.subscriptions add column if not exists paused boolean not null default false;
alter table public.subscriptions add column if not exists past_due_since timestamptz;

-- 会員かどうか：
--   ・契約が有効（active / trialing）で、一時停止していない。期間の終わりから2日までは、知らせの遅れを見込んで有効とみなす
--   ・支払いが遅れている（past_due）ときは、遅れ始めてから7日まで有効
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and not s.paused
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now() - interval '2 days'))
        or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '7 days')
      )
  );
$$;
revoke execute on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

-- 会員だけが読める原稿（第3〜11章、模擬試験）。name は ch03 … ch11、mock1、mock2
create table if not exists public.course_files (
  name text primary key check (name ~ '^(ch\d\d|mock\d)$'),
  body text not null,
  updated_at timestamptz not null default now()
);
alter table public.course_files enable row level security;
revoke all on public.course_files from anon, authenticated;
grant select on public.course_files to authenticated;
grant all on public.course_files to service_role;
drop policy if exists "会員だけが原稿を読む" on public.course_files;
create policy "会員だけが原稿を読む" on public.course_files for select to authenticated using ((select public.is_member()));
