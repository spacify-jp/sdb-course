-- 発信ごとの数字（2026-12-10）。Supabase の SQL Editor で実行する。何度実行してもよい。
-- metrics.sql・answers.sql・quotes.sql のあとに実行する。
--
-- ・「どの発信から来た人が、10問力試しを解き、登録し、会員になったか」を経路（src）ごとに数える
-- ・経路は assets/store.js が、はじめて来たときに決める（utm_source・?from=LINE・参照元のサイト）。
--   x / youtube / note / line / google / yahoo / bing / ai / eisei（旧サイト）/ book / direct / other など
-- ・first_visits：はじめて来た人の経路を1回だけ1行。だれの訪問かは持たない（名前・メール・IP なし）
-- ・answer_log.src：解き終わりの行に、その人の経路を足す（ログインしていない人も数えるため）
-- ・登録・会員の経路：ログインした人の学習記録（progress の sdb-src-v1）から読む
-- ・手で入れる数（Kindle・note の有料記事など）：ops_metrics_daily の source='manual'（週の始まりの月曜の日付）
-- ・週の判定（入れ替える発信）：非公開のリポジトリの ops/metrics/weekly.py が source='week' に入れる
-- ・見られるのは運営の人（advisor_staff）だけ。画面は admin/

-- 1. はじめて来た人の経路
create table if not exists public.first_visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  src text not null check (src ~ '^[a-z0-9_-]{1,20}$'),
  landing text check (char_length(landing) <= 40)
);
create index if not exists first_visits_at on public.first_visits (created_at);
alter table public.first_visits enable row level security;
revoke all on public.first_visits from anon, authenticated;
-- 2026-12-11：どの記事・動画・入口から来たか（utm_campaign＋utm_content、または ?from= のくわしい名前）
alter table public.first_visits add column if not exists campaign text check (campaign is null or campaign ~ '^[a-z0-9_.:-]{1,80}$');
grant insert (src, landing, campaign) on public.first_visits to anon, authenticated;
grant all on public.first_visits to service_role;
drop policy if exists "first_visits_insert" on public.first_visits;
create policy "first_visits_insert" on public.first_visits for insert to anon, authenticated with check (true);

-- 2. 解き終わりの行に経路
alter table public.answer_log add column if not exists src text check (src is null or src ~ '^[a-z0-9_-]{1,20}$');
grant insert (course, kind, set_id, score, total, items, src) on public.answer_log to anon, authenticated;

-- 3. 毎日の控えに、手で入れる数（manual）と週の判定（week）を足す
alter table public.ops_metrics_daily drop constraint if exists ops_metrics_daily_source_check;
alter table public.ops_metrics_daily add constraint ops_metrics_daily_source_check check (source in ('db', 'ext', 'manual', 'week'));

-- 4. 手で入れる数を書く（運営の人だけ）。p_day は週の始まり（月曜）。今の値に足し合わせる（同じ項目は上書き）
create or replace function public.ops_manual_put(p_day date, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur jsonb;
begin
  if not public.is_advisor_staff() then raise exception 'not_staff'; end if;
  if p_day is null or jsonb_typeof(p_data) <> 'object' then raise exception 'bad_input'; end if;
  if exists (select 1 from jsonb_each(p_data) e where jsonb_typeof(e.value) not in ('number', 'null')) then raise exception 'bad_input'; end if;
  p_day := p_day - ((extract(isodow from p_day)::int) - 1);   -- その週の月曜にそろえる
  insert into public.ops_metrics_daily (day, source, data, updated_at)
  values (p_day, 'manual', jsonb_strip_nulls(p_data), now())
  on conflict (day, source) do update set data = jsonb_strip_nulls(public.ops_metrics_daily.data || p_data), updated_at = now()
  returning data into cur;
  return cur;
end $$;
revoke execute on function public.ops_manual_put(date, jsonb) from public, anon;
grant execute on function public.ops_manual_put(date, jsonb) to authenticated;

-- 5. 経路ごとの数（この7日・28日）と、手で入れた数・週の判定・見積りの依頼
create or replace function public.ops_channels()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare res jsonb;
begin
  if not public.is_advisor_staff() then raise exception 'not_staff'; end if;
  with w(n) as (values (7), (28)),
  usrc as (
    select u.id, u.created_at, coalesce(p.value ->> 's', 'unknown') src
      from auth.users u left join public.progress p on p.user_id = u.id and p.key = 'sdb-src-v1'
     where public.ops_counted(u.id)),   -- 数え始めより前の登録と運営の人は数えない（2026-12-13）
  rows as (
    -- 来た人は 2026-12-13 から（それより前は機械の巡回が混じっていて、人と見分けられない。assets/store.js が人の操作のあとに送るようにした日）
    select w.n, f.src, 'visits' k from w join public.first_visits f on f.created_at > now() - make_interval(days => w.n)
      and f.created_at >= public.ops_count_from()
    union all
    select w.n, coalesce(a.src, 'unknown'), case when a.kind = 'quiz' then 'quiz' else 'finish' end
      from w join public.answer_log a on a.created_at > now() - make_interval(days => w.n) and a.set_id not like '%:r'
      and a.created_at >= public.ops_count_from()   -- 解答も人だけの数を数え始めた日から（2026-12-13）
    union all
    select w.n, u.src, 'signups' from w join usrc u on u.created_at > now() - make_interval(days => w.n)
    union all
    select w.n, u.src, 'members' from w join public.subscriptions s on s.created_at > now() - make_interval(days => w.n)
      and s.status in ('active', 'trialing', 'past_due') and coalesce(s.plan, '') not in ('org', 'corporate')
      join usrc u on u.id = s.user_id
  ),
  agg as (select n, src, jsonb_object_agg(k, c) v from (select n, src, k, count(*) c from rows group by 1, 2, 3) t group by 1, 2),
  -- 記事・動画・入口ごと（28日。2026-12-11）。登録と会員は、その人の学習記録（sdb-src-v1 の c）から
  ucamp as (
    select u.id, u.created_at, coalesce(p.value ->> 's', 'unknown') src, p.value ->> 'c' camp
      from auth.users u join public.progress p on p.user_id = u.id and p.key = 'sdb-src-v1' where p.value ->> 'c' is not null and public.ops_counted(u.id)),
  crow as (
    select f.src, f.campaign camp, 'visits' k from public.first_visits f
     where f.campaign is not null and f.created_at > now() - interval '28 days' and f.created_at >= public.ops_count_from()
    union all
    select u.src, u.camp, 'signups' from ucamp u where u.created_at > now() - interval '28 days'
    union all
    select u.src, u.camp, 'members' from ucamp u join public.subscriptions s on s.user_id = u.id
      and s.status in ('active', 'trialing', 'past_due') and coalesce(s.plan, '') not in ('org', 'corporate')
  ),
  cagg as (select src, camp, jsonb_object_agg(k, c) v, sum(c) filter (where k = 'visits') vis, sum(c) filter (where k <> 'visits') conv
             from (select src, camp, k, count(*) c from crow group by 1, 2, 3) t group by 1, 2)
  select jsonb_build_object(
    'campaigns', coalesce((select jsonb_agg(jsonb_build_object('src', src, 'c', camp) || v order by coalesce(conv, 0) desc, coalesce(vis, 0) desc)
                             from (select * from cagg order by coalesce(conv, 0) desc, coalesce(vis, 0) desc limit 60) t), '[]'::jsonb),
    'd7', coalesce((select jsonb_object_agg(src, v) from agg where n = 7), '{}'::jsonb),
    'd28', coalesce((select jsonb_object_agg(src, v) from agg where n = 28), '{}'::jsonb),
    'members_by_src', coalesce((select jsonb_object_agg(src, c) from (
        select u.src, count(*) c from public.subscriptions s join usrc u on u.id = s.user_id
         where s.status in ('active', 'trialing', 'past_due') and coalesce(s.plan, '') not in ('org', 'corporate') group by 1) t), '{}'::jsonb),
    'quotes', jsonb_build_object(
        'd7', (select count(*) from public.quote_requests where created_at > now() - interval '7 days'),
        'd28', (select count(*) from public.quote_requests where created_at > now() - interval '28 days'),
        'all', (select count(*) from public.quote_requests)),
    'canceled', jsonb_build_object(
        'd7', (select count(*) from public.subscriptions where status = 'canceled' and updated_at > now() - interval '7 days'),
        'd28', (select count(*) from public.subscriptions where status = 'canceled' and updated_at > now() - interval '28 days')),
    'manual', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'data', data) order by day desc)
                          from public.ops_metrics_daily where source = 'manual' and day > current_date - 120), '[]'::jsonb),
    'week', (select jsonb_build_object('day', day, 'data', data) from public.ops_metrics_daily where source = 'week' order by day desc limit 1),
    'at', now()) into res;
  return res;
end $$;
revoke execute on function public.ops_channels() from public, anon;
grant execute on function public.ops_channels() to authenticated;
