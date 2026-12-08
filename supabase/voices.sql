-- 合格した人の声（Supabase の SQL Editor で実行する。何度実行してもよい）
-- 受験のあとの1問で「合格した」と答えた人に、載せてよいかを確かめたうえで書いてもらう。
-- サイトは書き込むだけ。読むのは非公開のリポジトリの定期処理だけ。載せるのは点検を通ったものだけ（data/voices.json）。
-- メールアドレスは取らない。名前は本人が決めた呼び名（任意）。
create table if not exists public.voices (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text check (char_length(name) <= 20),
  role text check (char_length(role) <= 30),
  body text not null check (char_length(body) between 20 and 400),
  score smallint check (score between 1 and 5),
  consent boolean not null check (consent)
);
alter table public.voices enable row level security;
revoke all on public.voices from anon, authenticated;
grant insert (name, role, body, score, consent) on public.voices to anon, authenticated;
grant all on public.voices to service_role;
drop policy if exists "voices_insert" on public.voices;
create policy "voices_insert" on public.voices for insert to anon, authenticated with check (consent);
