-- 1問アンケート（学ぶ人の満足度。Supabase の SQL Editor で実行する。何度実行してもよい）
-- 名前もメールアドレスも取らない。サイトは書き込むだけ。読むのは非公開のリポジトリの定期処理（満足度の守りの線）だけ
create table if not exists public.survey (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('day7','pass','fail','cancel')),
  score smallint not null check (score between 1 and 5),
  comment text check (char_length(comment) <= 500)
);
alter table public.survey enable row level security;
revoke all on public.survey from anon, authenticated;
grant insert (kind, score, comment) on public.survey to anon, authenticated;
grant all on public.survey to service_role;
drop policy if exists "survey_insert" on public.survey;
create policy "survey_insert" on public.survey for insert to anon, authenticated with check (true);

-- 2026-12-08：受験のあとの1問で「合格できなかった」（fail）を足した
alter table public.survey drop constraint if exists survey_kind_check;
alter table public.survey add constraint survey_kind_check check (kind in ('day7','pass','fail','cancel'));

-- 2026-12-08：サイトの各所の「ご意見を送る」（feedback/）の受け口を、この表にまとめた（kind=fb）。満足度は任意、どのページから来たかを page に残す
alter table public.survey add column if not exists page text check (char_length(page) <= 200);
alter table public.survey alter column score drop not null;
alter table public.survey drop constraint if exists survey_kind_check;
alter table public.survey add constraint survey_kind_check check (kind in ('day7','pass','fail','cancel','fb'));
alter table public.survey drop constraint if exists survey_score_needed;
alter table public.survey add constraint survey_score_needed check (kind = 'fb' or score is not null);
grant insert (kind, score, comment, page) on public.survey to anon, authenticated;

-- 2026-12-08：合格のあとの追跡（f3・f6・f12＝合格から3・6・12か月）。score は 1 通した、2 出したが通っていない、3 まだ出していない、4 仕事では使っていない
alter table public.survey drop constraint if exists survey_kind_check;
alter table public.survey add constraint survey_kind_check check (kind in ('day7','pass','fail','cancel','fb','f3','f6','f12'));
