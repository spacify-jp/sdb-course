-- 問題の分析（品質線）のための解答の記録。Supabase の SQL Editor で実行する。何度実行してもよい
-- 名前もメールアドレスも、だれの解答かも持たない。1回の解き終わり（10問力試し・章末テストの通し・模擬試験）ごとに1行
-- サイトは書き込むだけ。読むのは非公開のリポジトリの月1回の集計（正答率・識別力・誤答の選ばれ方）だけ
create table if not exists public.answer_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  course text not null check (course in ('sdb','marketer','analysis')),
  kind text not null check (kind in ('quiz','test','mock')),
  set_id text not null check (char_length(set_id) <= 40),         -- quiz / ch03 / mock1 など
  score smallint not null check (score >= 0),
  total smallint not null check (total between 1 and 200),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 200)  -- [{"q":"ch03-t01","p":2,"ok":true}, ...]（p は選んだ選択肢、未回答は null）
-- 2回目からの解き直しは set_id の末尾が ":r"（例 ch04:r）。分析では数えない
);
create index if not exists answer_log_set on public.answer_log (course, set_id, created_at);
alter table public.answer_log enable row level security;
revoke all on public.answer_log from anon, authenticated;
grant insert (course, kind, set_id, score, total, items) on public.answer_log to anon, authenticated;
grant all on public.answer_log to service_role;
drop policy if exists "answer_log_insert" on public.answer_log;
create policy "answer_log_insert" on public.answer_log for insert to anon, authenticated with check (score <= total);
