-- LINE の「毎日の学習案内」（2026-12-16 佐藤さんの依頼。Supabase の SQL Editor で実行する。何度実行してもよい）
-- 毎朝、次に学ぶステップ（と、そのステップの音声・動画）を LINE で1通届ける。受け取るかどうかは本人がボタンで選ぶ。初めは受け取らない。
-- つなぎ方：学習ページの「記録と設定」で「LINE とつなぐ」を押す → 6桁のコード（30分有効）が出る →
--   LINE の公式アカウントにそのコードを送る（ボタンで送る文が入った状態で LINE が開く）→ Edge Function line-webhook が line_link_by_code で本人とつなぐ。
-- オンとオフは、記録と設定のボタン（line_daily_set）か、LINE の中のボタン・「停止」「再開」の言葉（line_daily_by_line）で切り替える。
-- 友だちを外した（ブロックした）ときは、自動でオフにする（line_unfollow）。
-- 送るのは非公開のリポジトリの ops/line/daily.py（毎朝。送った日は last_sent に入れ、1日1通まで）。
create table if not exists public.line_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  line_user_id text unique,                  -- LINE の userId（U で始まる33文字）。つながる前は null
  daily_on boolean not null default false,   -- 毎日の学習案内を受け取るか
  link_code text unique,                     -- つなぐための6桁（使ったら消す）
  link_code_until timestamptz,
  linked_at timestamptz,
  last_sent date,                            -- 最後に学習案内を送った日（日本時間）
  updated_at timestamptz not null default now()
);
alter table public.line_links enable row level security;
revoke all on public.line_links from anon, authenticated;
grant all on public.line_links to service_role;
-- 本人も表は直接読まない（LINE の userId は画面に出さない）。読むのは line_me() だけ

-- 本人の状態（つながっているか、受け取るか）
create or replace function public.line_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('linked', coalesce(l.line_user_id is not null, false), 'daily_on', coalesce(l.daily_on and l.line_user_id is not null, false))
  from (select 1) x left join line_links l on l.user_id = auth.uid();
$$;

-- つなぐための6桁のコードを出す（30分有効。出すたびに新しくする）
create or replace function public.line_link_code() returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c text;
begin
  if uid is null then raise exception 'login required'; end if;
  loop
    c := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from line_links where link_code = c and link_code_until > now());
  end loop;
  update line_links set link_code = null where link_code = c;   -- 期限切れの同じ番号を外す
  insert into line_links (user_id, link_code, link_code_until) values (uid, c, now() + interval '30 minutes')
    on conflict (user_id) do update set link_code = excluded.link_code, link_code_until = excluded.link_code_until, updated_at = now();
  return c;
end;
$$;

-- 受け取る・受け取らない（つながっているときだけ変わる）
create or replace function public.line_daily_set(p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update line_links set daily_on = p_on, updated_at = now() where user_id = auth.uid() and line_user_id is not null;
  return public.line_me();
end;
$$;

-- つながりを外す（LINE の userId も消す）
create or replace function public.line_unlink() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  delete from line_links where user_id = auth.uid();
  return public.line_me();
end;
$$;

-- ここから下は line-webhook（service_role）だけが呼ぶ
-- コードで本人とつなぎ、受け取るにする。返すのは ok / bad（違う・期限切れ）
create or replace function public.line_link_by_code(p_code text, p_line text) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if p_line !~ '^U[0-9a-f]{32}$' then return 'bad'; end if;
  select user_id into uid from line_links where link_code = p_code and link_code_until > now();
  if uid is null then return 'bad'; end if;
  delete from line_links where line_user_id = p_line and user_id <> uid;   -- 同じ LINE が別のアカウントとつながっていたら、そちらを外す
  update line_links set line_user_id = p_line, daily_on = true, linked_at = now(), link_code = null, link_code_until = null, updated_at = now()
    where user_id = uid;
  return 'ok';
end;
$$;

-- LINE の中のボタン・言葉で切り替える。返すのは on / off / none（つながっていない）
create or replace function public.line_daily_by_line(p_line text, p_on boolean) returns text
language plpgsql security definer set search_path = public as $$
begin
  update line_links set daily_on = p_on, updated_at = now() where line_user_id = p_line;
  if not found then return 'none'; end if;
  return case when p_on then 'on' else 'off' end;
end;
$$;

-- 友だちを外した（ブロックした）ら止める
create or replace function public.line_unfollow(p_line text) returns void
language sql security definer set search_path = public as $$
  update line_links set daily_on = false, updated_at = now() where line_user_id = p_line;
$$;

revoke all on function public.line_me(), public.line_link_code(), public.line_daily_set(boolean), public.line_unlink(),
  public.line_link_by_code(text, text), public.line_daily_by_line(text, boolean), public.line_unfollow(text) from public, anon;
grant execute on function public.line_me(), public.line_link_code(), public.line_daily_set(boolean), public.line_unlink() to authenticated;
revoke execute on function public.line_link_by_code(text, text), public.line_daily_by_line(text, boolean), public.line_unfollow(text) from authenticated;
grant execute on function public.line_link_by_code(text, text), public.line_daily_by_line(text, boolean), public.line_unfollow(text) to service_role;

-- ---- 火曜と金曜の記事の配信も、友だちが一人ずつオンオフできるようにする（2026-12-17 佐藤さんの依頼。ここから下も何度実行してもよい）
-- 記事の配信は友だち全員に届く（初めは受け取る）。サイトとつないでいない友だちも切り替えられるよう、LINE の userId で持つ。
-- line-webhook が、届いたできごとのたびに line_seen で友だちを覚え、ボタン・言葉（「記事停止」「記事再開」）で line_articles_set を呼ぶ。
-- 送る側（scripts/ops/line_articles.py）は、止めた人がいなければ今までどおり全員に、いれば止めた人を除いて送る。
create table if not exists public.line_prefs (
  line_user_id text primary key,             -- LINE の userId（U で始まる33文字）
  articles_on boolean not null default true, -- 火曜と金曜の記事の配信を受け取るか
  following boolean not null default true,   -- 友だちのままか（ブロックしたら false）
  first_seen timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.line_prefs enable row level security;
revoke all on public.line_prefs from anon, authenticated;
grant all on public.line_prefs to service_role;

-- 友だちを覚える（追加・メッセージ・ボタンのたび）
create or replace function public.line_seen(p_line text) returns void
language sql security definer set search_path = public as $$
  insert into line_prefs (line_user_id) select p_line where p_line ~ '^U[0-9a-f]{32}$'
    on conflict (line_user_id) do update set following = true, updated_at = case when line_prefs.following then line_prefs.updated_at else now() end;
$$;

-- 記事の配信を受け取る・止める。返すのは on / off
create or replace function public.line_articles_set(p_line text, p_on boolean) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_line !~ '^U[0-9a-f]{32}$' then return 'bad'; end if;
  insert into line_prefs (line_user_id, articles_on) values (p_line, p_on)
    on conflict (line_user_id) do update set articles_on = p_on, following = true, updated_at = now();
  return case when p_on then 'on' else 'off' end;
end;
$$;

-- いまの設定（ボタンの出し分けに使う）。daily は on / off / none（サイトとつないでいない）
create or replace function public.line_state(p_line text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'daily', coalesce((select case when daily_on then 'on' else 'off' end from line_links where line_user_id = p_line), 'none'),
    'articles', coalesce((select articles_on from line_prefs where line_user_id = p_line), true));
$$;

-- 友だちを外したら、学習案内を止め、友だちでない印を付ける（記事の配信の選択は残す）
create or replace function public.line_unfollow(p_line text) returns void
language sql security definer set search_path = public as $$
  update line_links set daily_on = false, updated_at = now() where line_user_id = p_line;
  update line_prefs set following = false, updated_at = now() where line_user_id = p_line;
$$;

revoke all on function public.line_seen(text), public.line_articles_set(text, boolean), public.line_state(text) from public, anon, authenticated;
grant execute on function public.line_seen(text), public.line_articles_set(text, boolean), public.line_state(text) to service_role;
