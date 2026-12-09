-- 運営の数字（2026-12-09）。Supabase の SQL Editor で実行する。何度実行してもよい。
-- schema.sql・courses.sql・advisor.sql・ほかの表の SQL のあとに実行する。
--
-- ・見る人：advisor_staff に入っている人（顧問チャットの確認と同じ運営の人）だけ。画面は admin/（noindex）
-- ・会員数・登録者数・購入・学習の動きは、この関数がその場で表から数える（毎日の控えが無くても出る）
-- ・Stripe の売上、Cloudflare のアクセス、LINE の友だち、X のフォロワーは、非公開のリポジトリの
--   ops/metrics/daily.py（毎朝の guards）が ops_metrics_daily に1日1行入れる
-- ・名前・メールアドレスは返さない。数だけ

-- 1. 契約が始まった日（今までの行は、この SQL を実行した日になる）
alter table public.subscriptions add column if not exists created_at timestamptz not null default now();

-- 2. 毎日の控え（source: db＝表から数えた数、ext＝Stripe・アクセス・LINE・X）
create table if not exists public.ops_metrics_daily (
  day date not null,
  source text not null check (source in ('db', 'ext')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (day, source)
);
alter table public.ops_metrics_daily enable row level security;
revoke all on public.ops_metrics_daily from anon, authenticated;
grant all on public.ops_metrics_daily to service_role;

-- 3. 今の会員数（講座×プラン）。is_member_of と同じ条件
create or replace function public.ops_members_now()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
    select s.course || ':' || coalesce(s.plan, '-') k, count(*) n
      from public.subscriptions s
     where not s.paused
       and ((s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now() - interval '2 days'))
            or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '7 days'))
     group by 1) t;
$$;
revoke execute on function public.ops_members_now() from public, anon, authenticated;

-- 4. 画面に出す数を1つの JSON で返す。運営の人でなければ断る。開くたびに、今日の db の控えを書く
create or replace function public.ops_dashboard(p_days int default 90)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d int := least(greatest(coalesce(p_days, 90), 7), 400);
  since date := (now() at time zone 'Asia/Tokyo')::date - (d - 1);
  today date := (now() at time zone 'Asia/Tokyo')::date;
  mem jsonb;
  cur jsonb;
  res jsonb;
begin
  if not public.is_advisor_staff() then raise exception 'not_staff'; end if;
  mem := public.ops_members_now();

  cur := jsonb_build_object(
    'users', (select count(*) from auth.users),
    'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'users_30d', (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'learners_7d', (select count(distinct user_id) from public.progress where updated_at > now() - interval '7 days'),
    'learners_30d', (select count(distinct user_id) from public.progress where updated_at > now() - interval '30 days'),
    'members', mem,
    'paid', (select coalesce(sum(v::int), 0) from jsonb_each_text(mem) e(k, v) where k not like '%:org'),
    'trialing', (select count(*) from public.subscriptions where status = 'trialing'),
    'past_due', (select count(*) from public.subscriptions where status = 'past_due'),
    'canceled_30d', (select count(*) from public.subscriptions where status = 'canceled' and updated_at > now() - interval '30 days'),
    'finishes_7d', (select count(*) from public.answer_log where created_at > now() - interval '7 days' and set_id not like '%:r'),
    'exam_paid', (select count(*) from public.exam_entries where paid_at is not null and status <> 'refunded'),
    'exam_yen', (select coalesce(sum(amount), 0) from public.exam_entries where paid_at is not null and status <> 'refunded'),
    'pdf', (select count(*) from public.pdf_orders where status in ('sent', 'pending', 'failed')),
    'pdf_yen', (select coalesce(sum(amount), 0) from public.pdf_orders where status in ('sent', 'pending', 'failed')),
    'reports', (select count(*) from public.report_purchases),
    'referrals', (select count(*) from public.referrals),
    'waitlist', (select coalesce(jsonb_object_agg(product, n), '{}'::jsonb) from (select product, count(*) n from public.waitlist group by 1) w),
    'survey_30d', (select jsonb_build_object('n', count(*), 'avg', round(avg(score), 2)) from public.survey where created_at > now() - interval '30 days' and kind <> 'fb')
  );

  insert into public.ops_metrics_daily (day, source, data, updated_at)
  values (today, 'db', jsonb_build_object('users', cur -> 'users', 'paid', cur -> 'paid', 'members', mem, 'learners_7d', cur -> 'learners_7d'), now())
  on conflict (day, source) do update set data = excluded.data, updated_at = now();

  with days as (select generate_series(since, today, interval '1 day')::date as dt),
  su as (select (created_at at time zone 'Asia/Tokyo')::date as dt, count(*) n from auth.users group by 1),
  sb as (select (created_at at time zone 'Asia/Tokyo')::date as dt, count(*) n from public.subscriptions group by 1),
  fi as (select (created_at at time zone 'Asia/Tokyo')::date as dt, count(*) n from public.answer_log where set_id not like '%:r' group by 1),
  le as (select (updated_at at time zone 'Asia/Tokyo')::date as dt, count(distinct user_id) n from public.progress group by 1)
  select jsonb_agg(jsonb_build_object(
           'day', days.dt,
           'signups', coalesce(su.n, 0),
           'users', (select count(*) from auth.users u where (u.created_at at time zone 'Asia/Tokyo')::date <= days.dt),
           'new_subs', coalesce(sb.n, 0),
           'finishes', coalesce(fi.n, 0),
           'learners', coalesce(le.n, 0),
           'db', (select m.data from public.ops_metrics_daily m where m.day = days.dt and m.source = 'db'),
           'ext', (select m.data from public.ops_metrics_daily m where m.day = days.dt and m.source = 'ext'))
         order by days.dt)
    into res
    from days left join su using (dt) left join sb using (dt) left join fi using (dt) left join le using (dt);

  return jsonb_build_object('now', cur, 'days', coalesce(res, '[]'::jsonb), 'at', now());
end $$;
revoke execute on function public.ops_dashboard(int) from public, anon;
grant execute on function public.ops_dashboard(int) to authenticated;
