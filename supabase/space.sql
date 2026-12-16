-- サットSPACE（事業と事業、人と人が出会う交流の場。2026-12-17 佐藤さんの依頼）。Supabase の SQL Editor で実行する。何度実行してもよい。
-- all_access.sql・advisor.sql・support.sql のあとに実行する（has_all_access・is_advisor_staff・support_tickets を使う）。
--
-- 流れ：登録（プロフィールと区分・ラベル）→ さがす（区分とラベルの掛け合わせ）→ つながりの申請 → 相手が承認したらメッセージ
-- ・画面は space/（説明）と space/app/（使う画面。assets/space.js）。ラベルの選択肢は data/space.json（id で持つ）
-- ・表は直接は読めない・書けない。すべて下の関数（security definer）を通し、関数の中で本人・上限・ブロックを確かめる
-- ・使える人は会員プランの人（has_all_access）と運営（advisor_staff）。無料の登録の人にひらくときは space_settings.free_join を true にする
-- ・上限の正本は space_settings。data/space.json の plans の文と合わせて直す
-- ・検索の並びは、ログイン・登録・更新の新しい順だけ（運営が選んで上に出すことはしない）
-- ・「求職中」「採用中」のラベルは入れていない（入れるなら職業安定法の届出を先にする）
-- ・運営の操作（所属の確認済みバッジ、使えなくする）は SQL Editor で：
--     select space_admin('<user_id>', p_verified => true);   select space_admin('<user_id>', p_suspended => true);
--   通報の一覧：select * from space_reports order by id desc;（通報は support_tickets にも kind=complaint で入り、佐藤さん確認の流れに乗る）

-- 1. 設定（1行だけ）
create table if not exists public.space_settings (
  id int primary key default 1 check (id = 1),
  free_join boolean not null default false,       -- 無料の登録の人も使えるか
  free_req_month int not null default 3,          -- 申請の数（月。日本時間の1日から数える）
  free_search_labels int not null default 1,      -- 1回のさがすで組み合わせられる条件の数（区分も1つと数える）
  free_viewers boolean not null default false,    -- 自分のページを見た人を見られるか
  member_req_month int not null default 20,
  member_search_labels int not null default 12,
  member_viewers boolean not null default true,
  msg_per_day int not null default 100,           -- 1人が1日に送れるメッセージの数（全部の相手を合わせて）
  decline_days int not null default 90,           -- 断られた相手に、もう一度申請できるまでの日数
  updated_at timestamptz not null default now()
);
insert into public.space_settings (id) values (1) on conflict (id) do nothing;

-- 2. プロフィール
create table if not exists public.space_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),        -- 表示の名前（本名でなくてよい）
  org text check (char_length(org) <= 100),                             -- 会社・団体・学校
  title text check (char_length(title) <= 60),                          -- 肩書き
  grp text not null check (grp in ('sp-biz', 'ns-biz', 'sp-pro', 'ns-pro')),
  labels text[] not null default '{}' check (cardinality(labels) <= 40
    and array_to_string(labels, ',') ~ '^([a-z0-9-]{1,20}(,[a-z0-9-]{1,20})*)?$'),
  headline text check (char_length(headline) <= 140),                   -- ひとこと
  about text check (char_length(about) <= 1500),                        -- 自己紹介・事業の紹介
  url text check (url is null or (url ~ '^https?://\S+$' and char_length(url) <= 300)),
  visible boolean not null default true,      -- false にすると検索に出ない（つながった相手とのやりとりは続く）
  verified boolean not null default false,    -- 所属の確認済み（運営が付ける）
  suspended boolean not null default false,   -- 運営が止めた
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  seen_at timestamptz not null default now()  -- 最後に使った時刻（並び順の「ログインの新しい順」）
);
create index if not exists space_profiles_labels_idx on public.space_profiles using gin (labels);

-- 3. つながり（申請と承認）
create table if not exists public.space_links (
  id bigint generated always as identity primary key,
  from_id uuid not null references public.space_profiles(user_id) on delete cascade,
  to_id uuid not null references public.space_profiles(user_id) on delete cascade,
  note text check (char_length(note) <= 300),   -- 申請に添えるひとこと
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  last_msg_at timestamptz,
  check (from_id <> to_id)
);
create unique index if not exists space_links_pair_idx on public.space_links (least(from_id, to_id), greatest(from_id, to_id)) where status in ('pending', 'accepted');
create index if not exists space_links_from_idx on public.space_links (from_id, created_at);
create index if not exists space_links_to_idx on public.space_links (to_id, status);

-- 4. メッセージ（承認されたつながりの中だけ）
create table if not exists public.space_msgs (
  id bigint generated always as identity primary key,
  link_id bigint not null references public.space_links(id) on delete cascade,
  sender uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists space_msgs_link_idx on public.space_msgs (link_id, id);
create index if not exists space_msgs_sender_idx on public.space_msgs (sender, created_at);

-- 5. ブロック・通報・見た人
create table if not exists public.space_blocks (
  blocker uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
create table if not exists public.space_reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references auth.users(id) on delete cascade,
  target uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('spam', 'sales', 'harass', 'fake', 'other')),
  body text check (char_length(body) <= 1000),
  status text not null default 'new',   -- new / checked / acted
  created_at timestamptz not null default now()
);
create table if not exists public.space_views (
  viewer uuid not null references auth.users(id) on delete cascade,
  viewed uuid not null references auth.users(id) on delete cascade,
  day date not null default (now() at time zone 'Asia/Tokyo')::date,
  at timestamptz not null default now(),
  primary key (viewer, viewed, day)
);
create index if not exists space_views_viewed_idx on public.space_views (viewed, at);

do $$ declare t text; begin
  foreach t in array array['space_settings', 'space_profiles', 'space_links', 'space_msgs', 'space_blocks', 'space_reports', 'space_views'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- 6. 中で使う関数
-- 使えるか：member（会員・運営）/ free（無料の登録。free_join のときだけ）/ null（使えない）
create or replace function public.space_tier()
returns text language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then null
    when public.has_all_access(auth.uid()) or public.is_advisor_staff() then 'member'
    when (select free_join from public.space_settings where id = 1) then 'free'
    else null end;
$$;

create or replace function public.space_limits(p_tier text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case p_tier
    when 'member' then jsonb_build_object('req_month', member_req_month, 'search_labels', member_search_labels, 'viewers', member_viewers)
    when 'free' then jsonb_build_object('req_month', free_req_month, 'search_labels', free_search_labels, 'viewers', free_viewers)
    else null end
  from public.space_settings where id = 1;
$$;

create or replace function public.space_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.space_blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.space_card(p public.space_profiles)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.user_id, 'name', p.name, 'org', p.org, 'title', p.title, 'grp', p.grp, 'labels', p.labels,
                            'headline', p.headline, 'verified', p.verified, 'seen_at', p.seen_at, 'created_at', p.created_at);
$$;

-- 2人のあいだのつながり（いちばん新しいもの）
create or replace function public.space_link_of(a uuid, b uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', l.id, 'status', l.status, 'mine', l.from_id = a, 'note', l.note)
  from public.space_links l
  where (l.from_id = a and l.to_id = b) or (l.from_id = b and l.to_id = a)
  order by (l.status in ('pending', 'accepted')) desc, l.id desc limit 1;
$$;

create or replace function public.space_month_start()
returns timestamptz language sql stable as $$
  select (date_trunc('month', now() at time zone 'Asia/Tokyo')) at time zone 'Asia/Tokyo';
$$;

do $$ declare f text; begin
  foreach f in array array['space_limits(text)', 'space_blocked(uuid, uuid)', 'space_card(public.space_profiles)', 'space_link_of(uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- 7. 画面から呼ぶ関数（ログインした人だけ）
-- 自分の状態：使えるか・上限・今月の申請の数・プロフィール・届いている申請と読んでいないメッセージの数
create or replace function public.space_me()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := public.space_tier(); p public.space_profiles;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  select * into p from public.space_profiles where user_id = me;
  if found and p.seen_at < now() - interval '10 minutes' then
    update public.space_profiles set seen_at = now() where user_id = me;
  end if;
  return jsonb_build_object(
    'tier', t, 'limits', public.space_limits(t),
    'used_month', (select count(*) from public.space_links where from_id = me and created_at >= public.space_month_start()),
    'profile', case when found then to_jsonb(p) - 'suspended' else null end,
    'suspended', coalesce(p.suspended, false),
    'incoming', (select count(*) from public.space_links where to_id = me and status = 'pending'),
    'unread', (select count(*) from public.space_msgs m join public.space_links l on l.id = m.link_id
               where (l.from_id = me or l.to_id = me) and m.sender <> me and m.read_at is null and l.status = 'accepted'));
end $$;

-- プロフィールを保存する（はじめての登録も）
create or replace function public.space_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := public.space_tier(); labs text[]; u text;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if t is null then return jsonb_build_object('error', 'tier'); end if;
  if coalesce(btrim(p->>'name'), '') = '' then return jsonb_build_object('error', 'name'); end if;
  if coalesce(p->>'grp', '') not in ('sp-biz', 'ns-biz', 'sp-pro', 'ns-pro') then return jsonb_build_object('error', 'grp'); end if;
  select coalesce(array_agg(distinct x), '{}') into labs
    from jsonb_array_elements_text(coalesce(p->'labels', '[]'::jsonb)) x where x ~ '^[a-z0-9-]{1,20}$';
  if cardinality(labs) > 40 then return jsonb_build_object('error', 'labels'); end if;
  u := nullif(btrim(coalesce(p->>'url', '')), '');
  if u is not null and u !~ '^https?://\S+$' then return jsonb_build_object('error', 'url'); end if;
  insert into public.space_profiles as s (user_id, name, org, title, grp, labels, headline, about, url, visible)
  values (me, left(btrim(p->>'name'), 60), nullif(left(btrim(coalesce(p->>'org', '')), 100), ''), nullif(left(btrim(coalesce(p->>'title', '')), 60), ''),
          p->>'grp', labs, nullif(left(btrim(coalesce(p->>'headline', '')), 140), ''), nullif(left(btrim(coalesce(p->>'about', '')), 1500), ''),
          left(u, 300), coalesce((p->>'visible')::boolean, true))
  on conflict (user_id) do update set name = excluded.name, org = excluded.org, title = excluded.title, grp = excluded.grp, labels = excluded.labels,
    headline = excluded.headline, about = excluded.about, url = excluded.url, visible = excluded.visible, updated_at = now(), seen_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- 登録をやめる（プロフィール・つながり・メッセージを消す）
create or replace function public.space_leave()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login'); end if;
  delete from public.space_profiles where user_id = auth.uid();
  delete from public.space_views where viewer = auth.uid() or viewed = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- さがす：区分（任意）とラベル（すべてを持つ人）。並びは login / new / updated。30件ずつ
create or replace function public.space_search(p_grp text default null, p_labels text[] default '{}', p_sort text default 'login', p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := public.space_tier(); lim jsonb; n int; rows jsonb; total int;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if t is null then return jsonb_build_object('error', 'tier'); end if;
  if not exists (select 1 from public.space_profiles where user_id = me and not suspended) then return jsonb_build_object('error', 'profile'); end if;
  p_labels := coalesce(p_labels, '{}'); p_grp := nullif(p_grp, '');
  lim := public.space_limits(t);
  n := cardinality(p_labels) + (case when p_grp is null then 0 else 1 end);
  if n > (lim->>'search_labels')::int then return jsonb_build_object('error', 'labels', 'max', (lim->>'search_labels')::int); end if;
  with hit as (
    select s from public.space_profiles s
    where s.user_id <> me and s.visible and not s.suspended
      and (p_grp is null or s.grp = p_grp) and s.labels @> p_labels
      and not public.space_blocked(me, s.user_id)
  ), page as (
    select h.s, row_number() over (order by case p_sort when 'new' then (h.s).created_at when 'updated' then (h.s).updated_at else (h.s).seen_at end desc, (h.s).user_id) as n
    from hit h
    order by n offset greatest(coalesce(p_offset, 0), 0) limit 30
  )
  select (select count(*) from hit), coalesce((select jsonb_agg(public.space_card(page.s) || jsonb_build_object('link', public.space_link_of(me, (page.s).user_id)) order by page.n) from page), '[]')
    into total, rows;
  return jsonb_build_object('items', rows, 'total', total);
end $$;

-- 1人のページ（見たことを記録する。ブロックの関係なら出さない）
create or replace function public.space_profile(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s public.space_profiles; lk jsonb;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if public.space_tier() is null then return jsonb_build_object('error', 'tier'); end if;
  if not exists (select 1 from public.space_profiles where user_id = me) then return jsonb_build_object('error', 'profile'); end if;
  select * into s from public.space_profiles where user_id = p_id;
  if not found or s.suspended or public.space_blocked(me, p_id) then return jsonb_build_object('error', 'gone'); end if;
  lk := public.space_link_of(me, p_id);
  if not s.visible and p_id <> me and coalesce(lk->>'status', '') not in ('pending', 'accepted') then return jsonb_build_object('error', 'gone'); end if;
  if p_id <> me then
    insert into public.space_views (viewer, viewed) values (me, p_id)
    on conflict (viewer, viewed, day) do update set at = now();
  end if;
  return public.space_card(s) || jsonb_build_object('about', s.about, 'url', s.url, 'link', lk, 'me', p_id = me,
    'blocked_by_me', exists (select 1 from public.space_blocks where blocker = me and blocked = p_id));
end $$;

-- つながりを申請する。相手からの申請が届いていれば、そのまま承認になる
create or replace function public.space_request(p_to uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := public.space_tier(); lim jsonb; st public.space_settings; back bigint; nid bigint;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if t is null then return jsonb_build_object('error', 'tier'); end if;
  if p_to = me then return jsonb_build_object('error', 'self'); end if;
  if not exists (select 1 from public.space_profiles where user_id = me and not suspended) then return jsonb_build_object('error', 'profile'); end if;
  if not exists (select 1 from public.space_profiles where user_id = p_to and not suspended and visible) or public.space_blocked(me, p_to) then
    return jsonb_build_object('error', 'gone'); end if;
  select * into st from public.space_settings where id = 1;
  select id into back from public.space_links where from_id = p_to and to_id = me and status = 'pending';
  if back is not null then
    update public.space_links set status = 'accepted', decided_at = now() where id = back;
    return jsonb_build_object('ok', true, 'accepted', true, 'id', back);
  end if;
  if exists (select 1 from public.space_links where least(from_id, to_id) = least(me, p_to) and greatest(from_id, to_id) = greatest(me, p_to) and status in ('pending', 'accepted')) then
    return jsonb_build_object('error', 'exists'); end if;
  if exists (select 1 from public.space_links where from_id = me and to_id = p_to and status = 'declined' and decided_at > now() - make_interval(days => st.decline_days)) then
    return jsonb_build_object('error', 'declined'); end if;
  lim := public.space_limits(t);
  if (select count(*) from public.space_links where from_id = me and created_at >= public.space_month_start()) >= (lim->>'req_month')::int then
    return jsonb_build_object('error', 'cap', 'max', (lim->>'req_month')::int); end if;
  insert into public.space_links (from_id, to_id, note) values (me, p_to, nullif(left(btrim(coalesce(p_note, '')), 300), '')) returning id into nid;
  return jsonb_build_object('ok', true, 'id', nid);
end $$;

-- 届いた申請に答える（承認・お断り）
create or replace function public.space_answer(p_link bigint, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login'); end if;
  update public.space_links set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now()
  where id = p_link and to_id = auth.uid() and status = 'pending';
  if not found then return jsonb_build_object('error', 'gone'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- 送った申請を取り下げる・つながりを外す
create or replace function public.space_withdraw(p_link bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login'); end if;
  update public.space_links set status = 'withdrawn', decided_at = now()
  where id = p_link and ((from_id = auth.uid() and status = 'pending') or ((from_id = auth.uid() or to_id = auth.uid()) and status = 'accepted'));
  if not found then return jsonb_build_object('error', 'gone'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- つながりの一覧：届いた申請・送った申請・つながっている相手（読んでいないメッセージの数つき）
create or replace function public.space_links_list()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  return jsonb_build_object(
    'incoming', coalesce((select jsonb_agg(public.space_card(p) || jsonb_build_object('link_id', l.id, 'note', l.note, 'at', l.created_at) order by l.id desc)
      from public.space_links l join public.space_profiles p on p.user_id = l.from_id
      where l.to_id = me and l.status = 'pending' and not p.suspended and not public.space_blocked(me, p.user_id)), '[]'),
    'outgoing', coalesce((select jsonb_agg(public.space_card(p) || jsonb_build_object('link_id', l.id, 'note', l.note, 'at', l.created_at) order by l.id desc)
      from public.space_links l join public.space_profiles p on p.user_id = l.to_id
      where l.from_id = me and l.status = 'pending'), '[]'),
    'connected', coalesce((select jsonb_agg(public.space_card(p) || jsonb_build_object('link_id', l.id, 'at', coalesce(l.last_msg_at, l.decided_at),
        'unread', (select count(*) from public.space_msgs m where m.link_id = l.id and m.sender <> me and m.read_at is null))
        order by coalesce(l.last_msg_at, l.decided_at) desc)
      from public.space_links l join public.space_profiles p on p.user_id = case when l.from_id = me then l.to_id else l.from_id end
      where (l.from_id = me or l.to_id = me) and l.status = 'accepted' and not p.suspended and not public.space_blocked(me, p.user_id)), '[]'));
end $$;

-- メッセージを読む（p_after より新しいもの。相手からのものに既読を付ける）
create or replace function public.space_thread(p_link bigint, p_after bigint default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l public.space_links; other uuid;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  select * into l from public.space_links where id = p_link and (from_id = me or to_id = me);
  if not found or l.status <> 'accepted' then return jsonb_build_object('error', 'gone'); end if;
  other := case when l.from_id = me then l.to_id else l.from_id end;
  if public.space_blocked(me, other) then return jsonb_build_object('error', 'gone'); end if;
  update public.space_msgs set read_at = now() where link_id = p_link and sender <> me and read_at is null;
  return jsonb_build_object(
    'other', (select public.space_card(p) from public.space_profiles p where p.user_id = other),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.sender = me, 'body', m.body, 'at', m.created_at, 'read', m.read_at is not null) order by m.id)
      from (select * from public.space_msgs where link_id = p_link and id > coalesce(p_after, 0) order by id desc limit 200) m), '[]'));
end $$;

-- メッセージを送る（1日の上限あり）
create or replace function public.space_send(p_link bigint, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l public.space_links; nid bigint;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if public.space_tier() is null then return jsonb_build_object('error', 'tier'); end if;
  if coalesce(btrim(p_body), '') = '' then return jsonb_build_object('error', 'empty'); end if;
  select * into l from public.space_links where id = p_link and (from_id = me or to_id = me);
  if not found or l.status <> 'accepted' or public.space_blocked(l.from_id, l.to_id) then return jsonb_build_object('error', 'gone'); end if;
  if exists (select 1 from public.space_profiles where user_id = me and suspended) then return jsonb_build_object('error', 'gone'); end if;
  if (select count(*) from public.space_msgs where sender = me and created_at > now() - interval '1 day') >= (select msg_per_day from public.space_settings where id = 1) then
    return jsonb_build_object('error', 'cap'); end if;
  insert into public.space_msgs (link_id, sender, body) values (p_link, me, left(btrim(p_body), 2000)) returning id into nid;
  update public.space_links set last_msg_at = now() where id = p_link;
  return jsonb_build_object('ok', true, 'id', nid);
end $$;

-- ブロックする・外す。ブロックすると、つながりと申請も止める
create or replace function public.space_block(p_id uuid, p_on boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if p_id = me then return jsonb_build_object('error', 'self'); end if;
  if p_on then
    insert into public.space_blocks (blocker, blocked) values (me, p_id) on conflict do nothing;
    update public.space_links set status = 'withdrawn', decided_at = now()
    where status in ('pending', 'accepted') and ((from_id = me and to_id = p_id) or (from_id = p_id and to_id = me));
  else
    delete from public.space_blocks where blocker = me and blocked = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.space_blocks_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.blocked, 'name', coalesce(p.name, '（登録をやめた方）'), 'org', p.org) order by b.created_at desc), '[]')
  from public.space_blocks b left join public.space_profiles p on p.user_id = b.blocked where b.blocker = auth.uid();
$$;

-- 運営に知らせる（通報）。support_tickets にも入れて、佐藤さん確認の流れに乗せる
create or replace function public.space_report(p_id uuid, p_reason text, p_body text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); em text; nm text; why text;
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if p_reason not in ('spam', 'sales', 'harass', 'fake', 'other') then return jsonb_build_object('error', 'reason'); end if;
  if (select count(*) from public.space_reports where reporter = me and created_at > now() - interval '1 day') >= 10 then return jsonb_build_object('error', 'cap'); end if;
  insert into public.space_reports (reporter, target, reason, body) values (me, p_id, p_reason, nullif(left(btrim(coalesce(p_body, '')), 1000), ''));
  select email into em from auth.users where id = me;
  select name into nm from public.space_profiles where user_id = p_id;
  why := case p_reason when 'spam' then '同じ文面の大量の送信' when 'sales' then 'しつこい営業・勧誘' when 'harass' then 'いやがらせ・不快な言葉'
                       when 'fake' then 'プロフィールが偽り' else 'そのほか' end;
  begin
    if em is not null then
      insert into public.support_tickets (email, kind, body, page)
      values (em, 'complaint', left('サットSPACE の通報。相手 ' || coalesce(nm, '?') || '（' || p_id || '）、理由 ' || why || E'\n' || coalesce(p_body, ''), 4000), 'space/app/');
    end if;
  exception when others then null;   -- 問い合わせの表が無くても、通報そのものは受け付ける
  end;
  return jsonb_build_object('ok', true);
end $$;

-- 自分のページを見た人（この30日。上限の表で見られる人だけ）
create or replace function public.space_viewers()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := public.space_tier();
begin
  if me is null then return jsonb_build_object('error', 'login'); end if;
  if t is null or not coalesce((public.space_limits(t)->>'viewers')::boolean, false) then return jsonb_build_object('error', 'tier'); end if;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(public.space_card(p) || jsonb_build_object('at', v.at, 'link', public.space_link_of(me, p.user_id)) order by v.at desc)
    from (select viewer, max(at) as at from public.space_views where viewed = me and at > now() - interval '30 days' group by viewer order by max(at) desc limit 100) v
    join public.space_profiles p on p.user_id = v.viewer
    where p.visible and not p.suspended and not public.space_blocked(me, p.user_id)), '[]'));
end $$;

-- 運営：所属の確認済みバッジ・止める（advisor_staff だけ）
create or replace function public.space_admin(p_id uuid, p_verified boolean default null, p_suspended boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_advisor_staff() then return jsonb_build_object('error', 'staff'); end if;
  update public.space_profiles set verified = coalesce(p_verified, verified), suspended = coalesce(p_suspended, suspended) where user_id = p_id;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  return jsonb_build_object('ok', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['space_tier()', 'space_me()', 'space_save(jsonb)', 'space_leave()', 'space_search(text, text[], text, int)', 'space_profile(uuid)',
    'space_request(uuid, text)', 'space_answer(bigint, boolean)', 'space_withdraw(bigint)', 'space_links_list()', 'space_thread(bigint, bigint)',
    'space_send(bigint, text)', 'space_block(uuid, boolean)', 'space_blocks_list()', 'space_report(uuid, text, text)', 'space_viewers()',
    'space_admin(uuid, boolean, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
