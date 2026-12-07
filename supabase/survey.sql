-- 1問アンケート（学ぶ人の満足度。Supabase の SQL Editor で実行する。何度実行してもよい）
-- 名前もメールアドレスも取らない。サイトは書き込むだけ。読むのは非公開のリポジトリの定期処理（満足度の守りの線）だけ
create table if not exists public.survey (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('day7','pass','cancel')),
  score smallint not null check (score between 1 and 5),
  comment text check (char_length(comment) <= 500)
);
alter table public.survey enable row level security;
revoke all on public.survey from anon, authenticated;
grant insert (kind, score, comment) on public.survey to anon, authenticated;
grant all on public.survey to service_role;
drop policy if exists "survey_insert" on public.survey;
create policy "survey_insert" on public.survey for insert to anon, authenticated with check (true);
