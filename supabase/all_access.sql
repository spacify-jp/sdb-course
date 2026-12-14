-- 会員プランを1つにまとめる（2026-12-15。佐藤さんの決定「個人向けは月額1,480円ですべて使える」）。
-- Supabase の SQL Editor で実行する。何度実行してもよい。courses.sql・reports.sql・advisor.sql・shop.sql・ai.sql のあとに実行する。
--
-- ・有効な会員の契約（講座 sdb・marketer・analysis・report のどれか。法人の席 plan='org' も含む）が1つでもあれば、
--   検定対策講座・ビジネス活用講座・解析エンジニア講座・業界別レポート（全業界）・PDF版・AI に聞く（会員の回数）をすべて使える
-- ・新しい申し込みは検定対策講座のキー sdb の月額（Stripe の検索キー sdb_monthly_1480）だけ。講座キーと表は今のまま使う
-- ・前からの契約（買い切り・年額・ビジネス活用の月額/年額・レポートの月額）は、その料金と期限のまま、全部使える
-- ・有料顧問チャット（advisor）は新しい受付を止めた。今の契約は解約まで今までどおり（全部使える会員にはならない）

-- 1. 会員の契約があるか（人を指定して。is_member_of と ai_entitlements が使う）
create or replace function public.has_all_access(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user
      and s.course in ('sdb', 'marketer', 'analysis', 'report')
      and not s.paused
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now() - interval '2 days'))
        or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '7 days')
      )
  );
$$;
revoke execute on function public.has_all_access(uuid) from public, anon, authenticated;
grant execute on function public.has_all_access(uuid) to service_role;

-- 2. 講座ごとの判定：講座とレポートは「会員の契約が1つでもあれば」。顧問チャット（advisor）は今までどおり、その契約で
create or replace function public.is_member_of(p_course text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_course in ('sdb', 'marketer', 'analysis', 'report') then public.has_all_access((select auth.uid()))
    else exists (
      select 1 from public.subscriptions s
      where s.user_id = (select auth.uid())
        and s.course = p_course
        and not s.paused
        and (
          (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now() - interval '2 days'))
          or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '7 days')
        )
    )
  end;
$$;
revoke execute on function public.is_member_of(text) from public, anon;
grant execute on function public.is_member_of(text) to authenticated;

-- 3. AI に聞く：会員なら、すべての講座とレポートを根拠に使える
create or replace function public.ai_entitlements(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with subs as (
    select s.course from public.subscriptions s
    where s.user_id = p_user and not s.paused
      and ((s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now() - interval '2 days'))
           or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '7 days'))
  ), staff as (
    select exists (select 1 from public.advisor_staff st join auth.users u on lower(u.email) = st.email where u.id = p_user) v
  ), allx as (
    select public.has_all_access(p_user) v
  )
  select jsonb_build_object(
    'courses', case when (select v from allx) then '["sdb", "marketer", "analysis", "report"]'::jsonb
                    else coalesce((select jsonb_agg(distinct course) from subs), '[]') end,
    'reports', coalesce((select jsonb_agg(distinct p.report_id) from public.report_purchases p where p.user_id = p_user), '[]'),
    'staff', (select v from staff),
    'member', (select v from staff) or exists (select 1 from subs) or exists (select 1 from public.report_purchases p where p.user_id = p_user)
  );
$$;
revoke execute on function public.ai_entitlements(uuid) from public, anon, authenticated;
grant execute on function public.ai_entitlements(uuid) to service_role;

-- 4. PDF版：会員は shop/pdf/ から、透かし入りの PDF を無料で受け取れる（1人1回。取り直しは注文の一覧から）
--    注文は pdf_orders に amount=0 で入り、非公開のリポジトリの ops/shop/deliver.py（1時間おき）が、買った人と同じように作ってメールで送る
create or replace function public.pdf_member_order(p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); nm text; mail text; v_no text; had text;
begin
  if uid is null then return jsonb_build_object('error', 'login'); end if;
  if not public.has_all_access(uid) then return jsonb_build_object('error', 'member'); end if;
  nm := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g'));
  if char_length(nm) < 1 or char_length(nm) > 40 then return jsonb_build_object('error', 'name'); end if;
  perform pg_advisory_xact_lock(hashtext('pdf:' || uid::text));
  select order_no into had from public.pdf_orders where user_id = uid and status <> 'refunded' limit 1;
  if had is not null then return jsonb_build_object('error', 'already', 'order_no', had); end if;
  select email into mail from auth.users where id = uid;
  if mail is null then return jsonb_build_object('error', 'login'); end if;
  v_no := 'P-' || to_char(now() at time zone 'Asia/Tokyo', 'YYYYMMDD') || '-M' || upper(substr(md5(uid::text || clock_timestamp()::text), 1, 5));
  insert into public.pdf_orders (order_no, user_id, email, name, item, amount) values (v_no, uid, mail, nm, 'sdb_pdf_member', 0);
  return jsonb_build_object('ok', true, 'order_no', v_no);
end $$;
revoke execute on function public.pdf_member_order(text) from public, anon;
grant execute on function public.pdf_member_order(text) to authenticated;
