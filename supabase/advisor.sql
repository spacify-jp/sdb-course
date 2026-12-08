-- 有料顧問チャット（2026-12-08）。Supabase の SQL Editor で実行する。何度実行してもよい。
-- schema.sql、membership.sql、courses.sql のあとに実行する。
--
-- 流れ：会員が質問を送る（advisor_ask）→ 非公開のリポジトリの定期処理が質問を書き出し、Claude が回答の下書き（仮説）を作る
--       → 下書きを advisor_drafts に入れる → 佐藤さんが確認画面（/advisor/desk/）で開いて直して送る（advisor_send）
--       → 会員の画面（/my/advisor/）に回答が出て、メールでも知らせる
-- 料金：個人 月額9,800円・月3問まで（Stripe の価格の検索キー advisor_monthly）。法人 月額50,000円・月10問まで（見積り。契約の行は手で入れ、plan を 'corporate' にする）
--
-- 確認する人（佐藤さん）のメールアドレスは、リポジトリに書かない。SQL Editor で1回だけ入れる：
--   insert into public.advisor_staff (email) values ('<確認する人のログインのメールアドレス>') on conflict do nothing;

-- 1. 契約の表に、講座 advisor を足す
alter table public.subscriptions drop constraint if exists subscriptions_course_check;
alter table public.subscriptions add constraint subscriptions_course_check check (course in ('sdb', 'marketer', 'analysis', 'advisor'));

-- 2. 確認する人
create table if not exists public.advisor_staff (
  email text primary key check (email = lower(email))
);
alter table public.advisor_staff enable row level security;
revoke all on public.advisor_staff from anon, authenticated;
grant all on public.advisor_staff to service_role;

create or replace function public.is_advisor_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.advisor_staff s where s.email = lower(coalesce((select auth.jwt()) ->> 'email', '')));
$$;
revoke execute on function public.is_advisor_staff() from public, anon;
grant execute on function public.is_advisor_staff() to authenticated;

-- 3. やりとり（質問と回答）。会員は自分の行だけ読める。書くのは下の関数だけ
create table if not exists public.advisor_messages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null check (author in ('client', 'advisor')),
  body text not null check (char_length(body) between 1 and 6000),
  reply_to bigint references public.advisor_messages(id) on delete cascade,
  status text not null default 'new',   -- 質問：new / exported / drafted / answered。回答：sent
  answered_at timestamptz,               -- 質問に回答した時刻
  notified_at timestamptz                -- 回答をメールで知らせた時刻
);
create index if not exists advisor_messages_user_idx on public.advisor_messages (user_id, created_at);
create index if not exists advisor_messages_status_idx on public.advisor_messages (status) where author = 'client';
alter table public.advisor_messages enable row level security;
revoke all on public.advisor_messages from anon, authenticated;
grant select on public.advisor_messages to authenticated;
grant all on public.advisor_messages to service_role;
drop policy if exists "本人と確認する人が読む" on public.advisor_messages;
create policy "本人と確認する人が読む" on public.advisor_messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_advisor_staff()));

-- 4. Claude の下書き（確認する人だけが読む。会員には見えない）
create table if not exists public.advisor_drafts (
  message_id bigint primary key references public.advisor_messages(id) on delete cascade,
  body text not null default '',         -- Claude の回答の下書き（仮説）
  notes text not null default '',        -- 確かめてほしい点、自信の度合い、根拠
  edited text,                           -- 確認する人が途中まで直した文（保存したとき）
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.advisor_drafts enable row level security;
revoke all on public.advisor_drafts from anon, authenticated;
grant select on public.advisor_drafts to authenticated;
grant all on public.advisor_drafts to service_role;
drop policy if exists "確認する人が読む" on public.advisor_drafts;
create policy "確認する人が読む" on public.advisor_drafts for select to authenticated using ((select public.is_advisor_staff()));

-- 5. 今月の残り（日本時間の暦の月で数える）。個人は月3問、法人（plan = 'corporate'）は月10問
create or replace function public.advisor_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  quota int;
  used int;
  m boolean := public.is_member_of('advisor');
begin
  if uid is null then return jsonb_build_object('member', false, 'staff', false); end if;
  select case when s.plan = 'corporate' then 10 else 3 end into quota from public.subscriptions s where s.user_id = uid and s.course = 'advisor';
  select count(*) into used from public.advisor_messages a
   where a.user_id = uid and a.author = 'client'
     and a.created_at >= (date_trunc('month', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo');
  return jsonb_build_object('member', m, 'staff', public.is_advisor_staff(), 'quota', coalesce(quota, 3), 'used', used);
end $$;
revoke execute on function public.advisor_status() from public, anon;
grant execute on function public.advisor_status() to authenticated;

-- 6. 質問を送る（会員だけ、今月の残りがあるときだけ）
create or replace function public.advisor_ask(p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  st jsonb := public.advisor_status();
  new_id bigint;
begin
  if not coalesce((st ->> 'member')::boolean, false) then raise exception 'not_member'; end if;
  if (st ->> 'used')::int >= (st ->> 'quota')::int then raise exception 'quota'; end if;
  if char_length(trim(coalesce(p_body, ''))) < 5 or char_length(p_body) > 4000 then raise exception 'length'; end if;
  insert into public.advisor_messages (user_id, author, body) values ((select auth.uid()), 'client', trim(p_body)) returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.advisor_ask(text) from public, anon;
grant execute on function public.advisor_ask(text) to authenticated;

-- 7. 確認する人の一覧（質問、送った人、下書き）。確認する人でなければ何も返さない
create or replace function public.advisor_queue()
returns table (id bigint, created_at timestamptz, user_id uuid, email text, body text, status text, answered_at timestamptz,
               draft text, notes text, edited text, drafted_at timestamptz, plan text, member boolean)
language sql stable security definer set search_path = '' as $$
  select m.id, m.created_at, m.user_id, p.email, m.body, m.status, m.answered_at,
         d.body, d.notes, d.edited, d.created_at, s.plan,
         (s.status in ('active', 'trialing', 'past_due') and not coalesce(s.paused, false))
    from public.advisor_messages m
    left join public.profiles p on p.id = m.user_id
    left join public.advisor_drafts d on d.message_id = m.id
    left join public.subscriptions s on s.user_id = m.user_id and s.course = 'advisor'
   where m.author = 'client' and public.is_advisor_staff()
     and (m.status <> 'answered' or m.answered_at > now() - interval '30 days')
   order by m.id desc
   limit 300;
$$;
revoke execute on function public.advisor_queue() from public, anon;
grant execute on function public.advisor_queue() to authenticated;

-- 8. 直している途中の文を残す
create or replace function public.advisor_save(p_id bigint, p_text text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'staff_only'; end if;
  insert into public.advisor_drafts (message_id, edited) values (p_id, p_text)
    on conflict (message_id) do update set edited = excluded.edited, updated_at = now();
  return true;
end $$;
revoke execute on function public.advisor_save(bigint, text) from public, anon;
grant execute on function public.advisor_save(bigint, text) to authenticated;

-- 9. 回答を送る（会員の画面に出る。メールの知らせは定期処理が送る）
create or replace function public.advisor_send(p_id bigint, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  q public.advisor_messages;
  new_id bigint;
begin
  if not public.is_advisor_staff() then raise exception 'staff_only'; end if;
  if char_length(trim(coalesce(p_body, ''))) < 1 then raise exception 'empty'; end if;
  select * into q from public.advisor_messages where id = p_id and author = 'client' for update;
  if not found then raise exception 'not_found'; end if;
  insert into public.advisor_messages (user_id, author, body, reply_to, status)
    values (q.user_id, 'advisor', trim(p_body), q.id, 'sent') returning id into new_id;
  update public.advisor_messages set status = 'answered', answered_at = now() where id = q.id;
  update public.advisor_drafts set edited = trim(p_body), updated_at = now() where message_id = q.id;
  return new_id;
end $$;
revoke execute on function public.advisor_send(bigint, text) from public, anon;
grant execute on function public.advisor_send(bigint, text) to authenticated;
