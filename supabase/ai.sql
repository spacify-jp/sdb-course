-- サイトの内容で答える AI チャット（2026-12-14。画面は ai/、回答は Edge Function ai-chat）
-- Supabase の SQL Editor で実行する（何度実行してもよい）。courses.sql・reports.sql・advisor.sql のあとに。
--
-- ・答えの根拠は、このサイトの講座・用語集・よくある質問・レポート・記事だけ。索引（ai_chunks・ai_df）は
--   非公開のリポジトリの ops/ai/index.py が作って入れる（GitHub Actions の ai-index.yml）
-- ・だれでも、ログイン（無料の登録）をすると3回まで無料。会員（どれかの講座・レポート・顧問チャットの契約）は1日 member_daily 回まで
-- ・会員の章とレポートの本文は、読める人の回答にだけ使う。読めない人には、その章の題名とリンクだけを「会員の章で詳しく」として出す
-- ・表はどれも本人が読むだけ。書くのは Edge Function（secret key）だけ
-- ・回数に数えるのは、答えが出たもの（ok）と、いま答えている途中のもの（3分以内の pending）。失敗・途中で止めたものは数えない

-- 1. 設定（1行だけ）
create table if not exists public.ai_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,      -- false にすると、だれも質問できない（止めるスイッチ）
  free_limit int not null default 3,          -- 会員でない人が質問できる回数（ずっとで。日ごとではない）
  member_daily int not null default 60,       -- 会員が1日に質問できる回数
  free_daily_total int not null default 400,  -- 会員でない人の質問の、全員を合わせた1日の上限（費用の守り）
  model text not null default 'claude-sonnet-5-5'   -- 2026-12-14 佐藤さんの指定で Haiku 5.5 から変更
);
insert into public.ai_settings (id) values (1) on conflict do nothing;
alter table public.ai_settings alter column model set default 'claude-sonnet-5-5';
update public.ai_settings set model = 'claude-sonnet-5-5' where id = 1 and model = 'claude-haiku-5-5';
alter table public.ai_settings enable row level security;
revoke all on public.ai_settings from anon, authenticated;
grant all on public.ai_settings to service_role;

-- 2. 索引。access は free（だれでも）・sdb・marketer・analysis（その講座の会員）・report:<id>（そのレポートを読める人）・core（いつも渡す要約）
create table if not exists public.ai_chunks (
  id text primary key,
  access text not null,
  kind text not null,            -- step / check / glossary / faq / report / article / career / core
  title text not null,           -- 出典に出す名前（例「検定対策講座 第3章 s2 …」）
  url text not null,             -- サイトの中の場所（いちばん上から。例 learn/#ch03/s2）
  body text not null,
  grams text[] not null default '{}',   -- 検索に使う言葉のかけら（2文字ずつ＋英数字の語）。索引を作るときに入れる
  updated_at timestamptz not null default now()
);
create index if not exists ai_chunks_grams_idx on public.ai_chunks using gin (grams);
alter table public.ai_chunks enable row level security;
revoke all on public.ai_chunks from anon, authenticated;
grant all on public.ai_chunks to service_role;

-- かけらごとに、いくつの塊に出てくるか（よく出るかけらほど検索の重みを軽くする）
create table if not exists public.ai_df (
  gram text primary key,
  df int not null
);
alter table public.ai_df enable row level security;
revoke all on public.ai_df from anon, authenticated;
grant all on public.ai_df to service_role;

-- 3. 会話と回数
create table if not exists public.ai_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_threads_user_idx on public.ai_threads (user_id, updated_at desc);
create table if not exists public.ai_messages (
  id bigint generated always as identity primary key,
  thread_id uuid not null references public.ai_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '' check (char_length(content) <= 40000),
  sources jsonb not null default '[]',   -- [{n, title, url}]
  locked jsonb not null default '[]',    -- 会員の章で詳しく [{title, url}]
  plan text not null default 'free' check (plan in ('free', 'member')),
  status text not null default 'ok' check (status in ('pending', 'ok', 'error')),
  tokens_in int, tokens_out int,
  created_at timestamptz not null default now()
);
create index if not exists ai_messages_thread_idx on public.ai_messages (thread_id, id);
create index if not exists ai_messages_user_idx on public.ai_messages (user_id, created_at);

alter table public.ai_threads enable row level security;
alter table public.ai_messages enable row level security;
revoke all on public.ai_threads, public.ai_messages from anon, authenticated;
grant select, delete on public.ai_threads to authenticated;
grant select on public.ai_messages to authenticated;
grant all on public.ai_threads, public.ai_messages to service_role;
drop policy if exists "本人の会話を読む" on public.ai_threads;
create policy "本人の会話を読む" on public.ai_threads for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "本人の会話を消す" on public.ai_threads;
create policy "本人の会話を消す" on public.ai_threads for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "本人の発言を読む" on public.ai_messages;
create policy "本人の発言を読む" on public.ai_messages for select to authenticated using (user_id = (select auth.uid()) and status <> 'pending');

-- 4. 読める範囲（その人の契約から）。is_member_of と同じ決まりを、人を指定して判定する
create or replace function public.ai_entitlements(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with subs as (
    select s.course from public.subscriptions s
    where s.user_id = p_user and not s.paused
      and ((s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now() - interval '2 days'))
           or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '7 days'))
  ), staff as (
    select exists (select 1 from public.advisor_staff st join auth.users u on lower(u.email) = st.email where u.id = p_user) v
  )
  select jsonb_build_object(
    'courses', coalesce((select jsonb_agg(distinct course) from subs), '[]'),
    'reports', coalesce((select jsonb_agg(distinct p.report_id) from public.report_purchases p where p.user_id = p_user), '[]'),
    'staff', (select v from staff),
    'member', (select v from staff) or exists (select 1 from subs) or exists (select 1 from public.report_purchases p where p.user_id = p_user)
  );
$$;
revoke execute on function public.ai_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.ai_entitlements(uuid) to service_role;

-- 画面に出す「あと何回」。ログインした本人だけ
create or replace function public.ai_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); e jsonb; st public.ai_settings; used int; today int;
begin
  if uid is null then return jsonb_build_object('login', false); end if;
  select * into st from public.ai_settings where id = 1;
  e := public.ai_entitlements(uid);
  select count(*) into used from public.ai_messages where user_id = uid and role = 'assistant' and plan = 'free' and (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'));
  select count(*) into today from public.ai_messages where user_id = uid and role = 'assistant' and (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'))
    and created_at >= date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo';
  return jsonb_build_object('login', true, 'enabled', st.enabled, 'member', (e->>'member')::boolean,
    'free_limit', st.free_limit, 'free_used', used, 'free_left', greatest(st.free_limit - used, 0),
    'member_daily', st.member_daily, 'today', today);
end $$;
revoke execute on function public.ai_status() from public, anon;
grant execute on function public.ai_status() to authenticated;

-- 5. 質問を受け付ける（回数を確かめ、質問と、答えの枠〔pending〕を入れる）。Edge Function だけが呼ぶ
-- 同じ人が同時に送っても回数を超えないよう、人ごとに順番に処理する
create or replace function public.ai_reserve(p_user uuid, p_thread uuid, p_q text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare st public.ai_settings; e jsonb; member boolean; used int; today int; all_free int; tid uuid := p_thread; aid bigint;
begin
  if p_q is null or char_length(btrim(p_q)) < 2 or char_length(p_q) > 2000 then return jsonb_build_object('error', 'length'); end if;
  perform pg_advisory_xact_lock(hashtext('ai:' || p_user::text));
  select * into st from public.ai_settings where id = 1;
  if not st.enabled then return jsonb_build_object('error', 'off'); end if;
  e := public.ai_entitlements(p_user);
  member := (e->>'member')::boolean;
  if exists (select 1 from public.ai_messages where user_id = p_user and status = 'pending' and created_at > now() - interval '3 minutes') then
    return jsonb_build_object('error', 'busy');
  end if;
  if member then
    select count(*) into today from public.ai_messages where user_id = p_user and role = 'assistant' and (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'))
      and created_at >= date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo';
    if today >= st.member_daily and not (e->>'staff')::boolean then return jsonb_build_object('error', 'daily'); end if;
  else
    select count(*) into used from public.ai_messages where user_id = p_user and role = 'assistant' and plan = 'free' and (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'));
    if used >= st.free_limit then return jsonb_build_object('error', 'quota', 'free_limit', st.free_limit); end if;
    select count(*) into all_free from public.ai_messages where role = 'assistant' and plan = 'free' and (status = 'ok' or (status = 'pending' and created_at > now() - interval '3 minutes'))
      and created_at >= date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo';
    if all_free >= st.free_daily_total then return jsonb_build_object('error', 'crowded'); end if;
  end if;
  if tid is null or not exists (select 1 from public.ai_threads where id = tid and user_id = p_user) then
    insert into public.ai_threads (user_id, title) values (p_user, left(regexp_replace(btrim(p_q), '\s+', ' ', 'g'), 40)) returning id into tid;
  else
    update public.ai_threads set updated_at = now() where id = tid;
  end if;
  insert into public.ai_messages (thread_id, user_id, role, content, plan) values (tid, p_user, 'user', btrim(p_q), case when member then 'member' else 'free' end);
  insert into public.ai_messages (thread_id, user_id, role, plan, status) values (tid, p_user, 'assistant', case when member then 'member' else 'free' end, 'pending') returning id into aid;
  return jsonb_build_object('thread_id', tid, 'msg_id', aid, 'member', member, 'model', st.model,
    'courses', e->'courses', 'reports', e->'reports', 'staff', e->'staff',
    'free_left', case when member then null else greatest(st.free_limit - used - 1, 0) end);
end $$;
revoke execute on function public.ai_reserve(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ai_reserve(uuid, uuid, text) to service_role;

-- 6. 検索：質問のかけら（p_grams）と重なる塊を、まれなかけらほど重く数えて上から返す。読めるかどうかは Edge Function が分ける
create or replace function public.ai_search(p_grams text[], p_k int default 16)
returns table (id text, access text, kind text, title text, url text, body text, score real)
language sql stable security definer set search_path = '' as $$
  with n as (select greatest(count(*), 1)::real n from public.ai_chunks),
  q as (
    select d.gram, ln((select n from n) / d.df) * (case when d.gram ~ '^[ぁ-ん]+$' then 0.3 else 1 end) as w
    from public.ai_df d where d.gram = any(p_grams) and d.df < (select n from n) * 0.2
  ),
  hit as (
    select c.id, sum(q.w) as s from public.ai_chunks c join q on q.gram = any(c.grams)
    where c.grams && (select coalesce(array_agg(gram), '{}') from q) and c.access <> 'core'
    group by c.id
  )
  select c.id, c.access, c.kind, c.title, c.url, c.body,
         (hit.s / (1 + ln(1 + char_length(c.body) / 1500.0)))::real as score
  from hit join public.ai_chunks c on c.id = hit.id
  order by score desc limit least(greatest(p_k, 1), 40);
$$;
revoke execute on function public.ai_search(text[], int) from public, anon, authenticated;
grant execute on function public.ai_search(text[], int) to service_role;

-- 7. 索引の入れ替え（非公開のリポジトリの ops/ai/index.py が、塊を入れたあとに呼ぶ）：今回入れなかった古い塊を消し、ai_df を数え直す
create or replace function public.ai_reindex(p_run timestamptz)
returns int language plpgsql security definer set search_path = '' as $$
declare k int;
begin
  delete from public.ai_chunks where updated_at < p_run;
  delete from public.ai_df where true;   -- API 経由では WHERE の無い delete が止められるので where true を付ける
  insert into public.ai_df (gram, df) select g, count(*) from public.ai_chunks, unnest(grams) g group by g;
  select count(*) into k from public.ai_chunks;
  return k;
end $$;
revoke execute on function public.ai_reindex(timestamptz) from public, anon, authenticated;
grant execute on function public.ai_reindex(timestamptz) to service_role;

-- 8. サイトに載っていないことへの質問のメモ（2026-12-14 佐藤さんの依頼「掲載されていない情報に関する質問が来たら、それをメモするようにして」）
--    AI が「資料に無かった」と判断したとき、答えの最後に印〔未掲載：…〕を付け、Edge Function がそれを外してここに書く。
--    新しい教材・記事・よくある質問のネタにする。だれの質問かは持たない（質問の文と、足りなかったことのまとめだけ）。見るのは admin/（運営の人だけ）
create table if not exists public.ai_gaps (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  question text not null,                    -- 来た質問（そのまま）
  missing text not null,                     -- サイトに無かったことの短いまとめ（AI が書く）
  done boolean not null default false        -- 教材・記事にしたら印を付ける
);
create index if not exists ai_gaps_created_idx on public.ai_gaps (created_at desc);
alter table public.ai_gaps enable row level security;
revoke all on public.ai_gaps from anon, authenticated;
grant all on public.ai_gaps to service_role;

create or replace function public.ai_gaps_list(p_limit int default 300)
returns setof public.ai_gaps language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'not_staff'; end if;
  return query select * from public.ai_gaps order by done, created_at desc limit least(greatest(p_limit, 1), 1000);
end $$;
revoke execute on function public.ai_gaps_list(int) from public, anon;
grant execute on function public.ai_gaps_list(int) to authenticated;

create or replace function public.ai_gap_done(p_id bigint, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'not_staff'; end if;
  update public.ai_gaps set done = p_done where id = p_id;
end $$;
revoke execute on function public.ai_gap_done(bigint, boolean) from public, anon;
grant execute on function public.ai_gap_done(bigint, boolean) to authenticated;
