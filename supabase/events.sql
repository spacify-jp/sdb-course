-- 月1回の無料勉強会の申し込み（events/。2026-12-17）。Supabase の SQL Editor で実行する。何度実行してもよい
-- サイトは書き込むだけ（メールアドレス・毎月の案内を受け取るか・どこから来たか）。読むのは非公開のリポジトリの ops/events/run.py（secret key）だけ。
-- LINE で「勉強会」と送った人は、line-webhook が event_line_join で入れる（line_user_id。メールは持たない）。
-- 案内を送ったかは mailed（ok＝受け付け・day＝前日・soon＝当日・after＝あとの案内）。取り消しは cancel_token（メールのリンク events/cancel/?t=）
create table if not exists public.event_signups (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session text not null check (session ~ '^[0-9]{4}-[0-9]{2}$'),
  email text check (char_length(email) <= 200 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  line_user_id text check (line_user_id ~ '^U[0-9a-f]{32}$'),
  every boolean not null default false,
  src text check (char_length(src) <= 80),
  cancel_token uuid not null default gen_random_uuid() unique,
  canceled_at timestamptz,
  mailed jsonb not null default '{}'::jsonb,
  check (email is not null or line_user_id is not null)
);
create unique index if not exists event_signups_email on public.event_signups (session, lower(email)) where email is not null;
create unique index if not exists event_signups_line on public.event_signups (session, line_user_id) where line_user_id is not null;
alter table public.event_signups enable row level security;
revoke all on public.event_signups from anon, authenticated;
grant insert (session, email, every, src) on public.event_signups to anon, authenticated;
grant all on public.event_signups to service_role;
drop policy if exists "event_signups_insert" on public.event_signups;
create policy "event_signups_insert" on public.event_signups for insert to anon, authenticated
  with check (email is not null and line_user_id is null and canceled_at is null and mailed = '{}'::jsonb);

-- 取り消し（その人のすべての回の申し込みと、毎月の案内）
create or replace function public.event_cancel(p_token uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r event_signups;
begin
  select * into r from event_signups where cancel_token = p_token;
  if not found then return 'none'; end if;
  update event_signups set canceled_at = coalesce(canceled_at, now()), every = false
   where (r.email is not null and lower(email) = lower(r.email)) or (r.line_user_id is not null and line_user_id = r.line_user_id);
  return 'ok';
end $$;
revoke all on function public.event_cancel(uuid) from public;
grant execute on function public.event_cancel(uuid) to anon, authenticated;

-- LINE で「勉強会」（参加）と「勉強会停止」（取り消し）。line-webhook（service_role）だけが呼ぶ
create or replace function public.event_line_join(p_line text, p_session text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_line !~ '^U[0-9a-f]{32}$' or p_session !~ '^[0-9]{4}-[0-9]{2}$' then return 'bad'; end if;
  insert into event_signups (session, line_user_id, every, src) values (p_session, p_line, true, 'line')
    on conflict (session, line_user_id) where line_user_id is not null do update set canceled_at = null, every = true;
  return 'ok';
end $$;
create or replace function public.event_line_leave(p_line text) returns text
language plpgsql security definer set search_path = public as $$
begin
  update event_signups set canceled_at = coalesce(canceled_at, now()), every = false where line_user_id = p_line;
  return 'ok';
end $$;
revoke all on function public.event_line_join(text, text) from public, anon, authenticated;
revoke all on function public.event_line_leave(text) from public, anon, authenticated;
grant execute on function public.event_line_join(text, text) to service_role;
grant execute on function public.event_line_leave(text) to service_role;
