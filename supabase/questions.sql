-- 無料の質問の受け口（Supabase の SQL Editor で実行する。何度実行してもよい）
-- サイトのフォームは書き込むだけ（読めない）。読むのは非公開のリポジトリの定期処理（secret key）だけ。
-- 回答は AI（Claude）が作り、自己点検を通ったものだけをメールで送る。自信のないもの、特定の事業者の推薦、
-- 法律・契約の相談は、AI では答えず運営者に回す。
create table if not exists public.questions (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  topic text not null default 'study' check (topic in ('study','exam','course','other')),
  body text not null check (char_length(body) between 5 and 2000),
  status text not null default 'new',        -- new / exported / answered / escalated / error
  token uuid not null default gen_random_uuid(),   -- 評価のリンク用（メールにだけ載せる）
  answered_at timestamptz,
  helpful boolean,                           -- 回答の下の「役に立った／立たなかった」
  rated_at timestamptz
);
alter table public.questions enable row level security;
revoke all on public.questions from anon, authenticated;
grant insert (email, topic, body) on public.questions to anon, authenticated;
grant all on public.questions to service_role;
drop policy if exists "質問を送る" on public.questions;
create policy "質問を送る" on public.questions for insert to anon, authenticated with check (status = 'new');

-- 回答の評価（メールのリンクから。id と token が合うときだけ、1回だけ記録する）
create or replace function public.rate_answer(qid bigint, qtoken uuid, ok boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.questions set helpful = ok, rated_at = now()
   where id = qid and token = qtoken and status = 'answered' and rated_at is null;
  return found;
end $$;
revoke all on function public.rate_answer(bigint, uuid, boolean) from public;
grant execute on function public.rate_answer(bigint, uuid, boolean) to anon, authenticated;
