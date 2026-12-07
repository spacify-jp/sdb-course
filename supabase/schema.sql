-- 会員制の表（Supabase の SQL Editor で実行する）。何度実行しても壊れないように書く。
-- 方針：どの表も「本人の行だけ」読み書きできる。契約の状態（subscriptions）は本人は読むだけで、
--       書き込みは Stripe の知らせを受けるプログラム（service_role）だけが行う。

-- 会員の情報
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

-- 学習の記録（ブラウザの localStorage のキーと値を、そのまま1行ずつ持つ）
create table if not exists public.progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (key like 'sdb-%' and length(key) <= 200),
  value jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- 契約の状態（Stripe から書き込む）
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'none',          -- active / trialing / past_due / canceled / none
  plan text,                                     -- monthly / yearly（講座ごとに分けたのは courses.sql）
  current_period_end timestamptz,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.progress enable row level security;
alter table public.subscriptions enable row level security;

-- 「APIの自動の許可」を切っているので、使う権限だけを明示して与える
revoke all on public.profiles, public.progress, public.subscriptions from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.progress to authenticated;
grant select on public.subscriptions to authenticated;
grant all on public.profiles, public.progress, public.subscriptions to service_role;

drop policy if exists "本人の会員情報を読む" on public.profiles;
create policy "本人の会員情報を読む" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "本人の会員情報を直す" on public.profiles;
create policy "本人の会員情報を直す" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "本人の学習記録を読む" on public.progress;
create policy "本人の学習記録を読む" on public.progress for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "本人の学習記録を足す" on public.progress;
create policy "本人の学習記録を足す" on public.progress for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "本人の学習記録を直す" on public.progress;
create policy "本人の学習記録を直す" on public.progress for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "本人の学習記録を消す" on public.progress;
create policy "本人の学習記録を消す" on public.progress for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "本人の契約を読む" on public.subscriptions;
create policy "本人の契約を読む" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);

-- 登録したら会員情報の行を自動で作る
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- すでに登録済みの人の行も作っておく
insert into public.profiles (id, email) select id, email from auth.users on conflict (id) do nothing;

-- ログインの画面で、登録済みのメールアドレスかどうかを見分ける（はじめての方には「アカウントを作成」と出すため）
-- 返すのは「ある／ない」だけ。メールの確認が済んでいない登録は「ない」とみなす。
create or replace function public.email_registered(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null);
$$;
revoke execute on function public.email_registered(text) from public;
grant execute on function public.email_registered(text) to anon, authenticated;
