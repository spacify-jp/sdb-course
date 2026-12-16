-- LINE でサットAIに聞く（2026-12-16 佐藤さんの依頼「LINEユーザーはその時点で会員登録みたいなものだから、すぐにサットAIを使えるようにして」）
-- Supabase の SQL Editor で実行する（何度実行してもよい）。ai.sql・line.sql のあとに。
-- ・LINE の友だちは、サイトとつながなくても、LINE の中でサットAIに聞ける。回数はサイトの無料の登録と同じ（ai_settings.free_limit。ずっとで3回）
-- ・サイトのアカウントとつないだ人（line_links）は、サイトと同じ数え方（会員は1日 member_daily 回、会員でなければ free_limit 回）。会話もサイトの履歴に残る
-- ・つないでいない人の質問と答えは ai_line_usage に入れる（LINE の userId だけ。名前は持たない）。
--   会員でない人の全員の1日の上限（free_daily_total）は、サイトと LINE を合わせて数える
-- ・呼ぶのは Edge Function ai-chat（line-webhook から。secret key）だけ
create table if not exists public.ai_line_usage (
  id bigint generated always as identity primary key,
  line_user_id text not null check (line_user_id ~ '^U[0-9a-f]{32}$'),
  question text not null check (char_length(question) <= 2000),
  answer text not null default '' check (char_length(answer) <= 40000),
  status text not null default 'pending' check (status in ('pending', 'ok', 'error')),
  tokens_in int, tokens_out int,
  created_at timestamptz not null default now()
);
create index if not exists ai_line_usage_user_idx on public.ai_line_usage (line_user_id, created_at);
alter table public.ai_line_usage enable row level security;
revoke all on public.ai_line_usage from anon, authenticated;
grant all on public.ai_line_usage to service_role;

-- LINE でつないだ人の会話は、LINE 用の1つのスレッドに続けて入れる
alter table public.line_links add column if not exists ai_thread uuid;

-- 質問を受け付ける。つないだ人は ai_reserve（サイトと同じ）、つないでいない人は ai_line_usage で数える
create or replace function public.ai_reserve_line(p_line text, p_q text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare st public.ai_settings; uid uuid; th uuid; r jsonb; used int; all_free int; uid_id bigint;
begin
  if p_line !~ '^U[0-9a-f]{32}$' then return jsonb_build_object('error', 'bad'); end if;
  if p_q is null or char_length(btrim(p_q)) < 2 or char_length(p_q) > 2000 then return jsonb_build_object('error', 'length'); end if;
  select user_id, ai_thread into uid, th from public.line_links where line_user_id = p_line;
  if uid is not null then
    r := public.ai_reserve(uid, th, p_q);
    if r ? 'thread_id' then update public.line_links set ai_thread = (r->>'thread_id')::uuid where user_id = uid; end if;
    return r || jsonb_build_object('linked', true, 'user_id', uid);
  end if;
  perform pg_advisory_xact_lock(hashtext('ai-line:' || p_line));
  select * into st from public.ai_settings where id = 1;
  if not st.enabled then return jsonb_build_object('error', 'off'); end if;
  if exists (select 1 from public.ai_line_usage where line_user_id = p_line and status = 'pending' and created_at > now() - interval '3 minutes') then
    return jsonb_build_object('error', 'busy');
  end if;
  select count(*) into used from public.ai_line_usage where line_user_id = p_line and (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'));
  if used >= st.free_limit then return jsonb_build_object('error', 'quota', 'free_limit', st.free_limit); end if;
  select (select count(*) from public.ai_messages where role = 'assistant' and plan = 'free' and (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'))
            and created_at >= date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')
       + (select count(*) from public.ai_line_usage where (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'))
            and created_at >= date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')
    into all_free;
  if all_free >= st.free_daily_total then return jsonb_build_object('error', 'crowded'); end if;
  insert into public.ai_line_usage (line_user_id, question) values (p_line, btrim(p_q)) returning id into uid_id;
  return jsonb_build_object('linked', false, 'usage_id', uid_id, 'member', false, 'model', st.model,
    'courses', '[]'::jsonb, 'reports', '[]'::jsonb, 'staff', false, 'free_left', greatest(st.free_limit - used - 1, 0));
end $$;
revoke execute on function public.ai_reserve_line(text, text) from public, anon, authenticated;
grant execute on function public.ai_reserve_line(text, text) to service_role;
