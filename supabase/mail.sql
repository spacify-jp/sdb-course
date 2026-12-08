-- 案内メール（講座の続きの案内、年額プランの案内）の受け取りの同意（Supabase の SQL Editor で実行する。何度実行してもよい）
-- 初めは「受け取らない」。本人が学習ページの「記録と設定」で選んだときだけ送る（特定電子メール法の同意）。
-- メールの「配信を止める」リンクは、ログインしていなくても mail_stop(token) で止められる。
alter table public.profiles add column if not exists marketing_ok boolean not null default false;
alter table public.profiles add column if not exists marketing_at timestamptz;
alter table public.profiles add column if not exists mail_token uuid not null default gen_random_uuid();

create or replace function public.mail_stop(t uuid) returns boolean
language sql security definer set search_path = public as $$
  update public.profiles set marketing_ok = false, marketing_at = now() where mail_token = t returning true;
$$;
revoke all on function public.mail_stop(uuid) from public;
grant execute on function public.mail_stop(uuid) to anon, authenticated;

-- 本人が書き換えられるのは、受け取りの選択だけにする（メールアドレスや mail_token は変えられない）
revoke update on public.profiles from authenticated;
grant update (marketing_ok, marketing_at) on public.profiles to authenticated;
