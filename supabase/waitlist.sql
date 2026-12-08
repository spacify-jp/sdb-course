-- 予約・待機リスト（開発線の「10〜30人で検証」と、レポートの要約版のお知らせ）。Supabase の SQL Editor で実行する。何度実行してもよい
-- サイトは書き込むだけ。読むのは非公開のリポジトリの定期処理（関門2の数字と、できたときのお知らせ）だけ
create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  product text not null check (product ~ '^[a-z0-9-]{2,40}$'),
  email text not null check (char_length(email) <= 200 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  note text check (char_length(note) <= 400),
  notified_at timestamptz,
  unique (product, email)
);
alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;
grant insert (product, email, note) on public.waitlist to anon, authenticated;
grant all on public.waitlist to service_role;
drop policy if exists "waitlist_insert" on public.waitlist;
create policy "waitlist_insert" on public.waitlist for insert to anon, authenticated with check (true);
