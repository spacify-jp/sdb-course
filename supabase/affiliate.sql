-- 紹介パートナー（インフルエンサーのアフィリエイト。2026-12-14）
-- Supabase の SQL Editor で実行する（何度実行してもよい。metrics.sql のあと）。
--
-- しくみ
-- ・紹介パートナー（affiliates）は運営が SQL で登録する：select affiliate_add('<ログインのメール>', 'SORA', '表示の名前');
-- ・パートナーのリンクは https://satellite-to-decision.com/?aff=SORA 。同じ文字列を「特典コード」の欄に入れても同じ扱い。
--   assets/store.js が sdb-aff-v1 に60日覚え、申し込みのときに stripe-checkout・exam へ渡す。
-- ・紹介で初めて買った人（affiliate_customers）の支払い（会員プラン・買い切り・受験料・PDF・レポート）に、
--   rate_pct ％の報酬（affiliate_sales）を付ける。months が空なら続くかぎりずっと（2026-12-14 佐藤さんの決定：毎月15%、続くかぎりずっと）、0 なら最初の1回だけ。有料顧問チャットと法人の契約は対象にしない。
-- ・報酬は hold_days 日たってから、返金・異議申し立てが無ければ、Edge Function affiliate（run。1日1回 GitHub Actions が呼ぶ）が
--   Stripe Connect の送金（transfers、source_transaction＝その支払い）でパートナーの Stripe の口座へ自動で送る。
--   パートナーの口座から銀行への振り込みは Stripe が自動で行う。
-- ・はじめの期間：紹介で買った人ごとに、最初の支払いから intro_months か月（3か月）の支払いは intro_rate_pct（50%）、そのあとは rate_pct（15%）。
--   「制度の開始から3か月」に切り替えるときは：update affiliate_settings set intro_until = '2027-03-14 00:00+09';
-- ・率・月数・保留の日数・フォロワーの割引は affiliate_settings の1行（パートナーごとに affiliates で上書きできる）。
--
-- 数は人だけ：来た人は first_visits（store.js が人の操作のあとに送ったもの）の campaign = 'aff-<コード>' を、数え始め（ops_count_from）から数える。

create table if not exists public.affiliate_settings (
  id int primary key default 1 check (id = 1),
  rate_pct numeric not null default 15 check (rate_pct >= 0 and rate_pct <= 100),   -- 報酬の率（お支払い額〔税込〕に対して）。2026-12-14 佐藤さんの決定「毎月15%」
  months int check (months is null or months >= 0),                                 -- 最初の支払いから何か月の支払いまで報酬を出すか（空＝続くかぎりずっと〔2026-12-14 佐藤さんの決定〕、0＝最初の1回だけ）
  intro_rate_pct numeric not null default 50 check (intro_rate_pct >= 0 and intro_rate_pct <= 100),   -- はじめの期間の率（2026-12-14 佐藤さん「初めの3ヶ月は50%」）
  intro_months int not null default 3 check (intro_months >= 0),   -- 紹介で買った人ごとに、最初の支払いから何か月の支払いを intro_rate_pct にするか（0＝はじめの期間なし）
  intro_until timestamptz,             -- これを入れると「人ごと」ではなく「制度の開始から」の読みに切り替わる：この時刻までの支払いを intro_rate_pct にする（intro_months は使わない）
  hold_days int not null default 14 check (hold_days >= 0),                          -- 送る前に待つ日数（返金・異議申し立ての確認）
  discount_pct int not null default 10 check (discount_pct >= 0 and discount_pct <= 50),  -- フォロワーの初回の割引（％。0＝割引なし。受験料には付けない）
  updated_at timestamptz not null default now()
);
insert into public.affiliate_settings (id) values (1) on conflict do nothing;

create table if not exists public.affiliates (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  code text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  user_id uuid unique references auth.users(id) on delete set null,   -- パートナー本人のログイン（ページを見る・口座を登録する）
  email text not null,
  name text not null,
  rate_pct numeric check (rate_pct is null or (rate_pct >= 0 and rate_pct <= 100)),   -- 空なら affiliate_settings の値
  months int check (months is null or months >= 0),   -- 空なら affiliate_settings の値（パートナーごとに区切りたいときだけ入れる）
  active boolean not null default true,
  stripe_account text unique,          -- Stripe Connect の口座（acct_…）
  payouts_ready boolean not null default false,   -- 本人確認と口座の登録が済み、送金を受けられる
  note text
);

-- 紹介で買った人（だれの紹介か。最初の支払いで決まり、あとから変わらない）
create table if not exists public.affiliate_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  affiliate_id bigint not null references public.affiliates(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 報酬の1件（支払い1回につき1行）
create table if not exists public.affiliate_sales (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  affiliate_id bigint not null references public.affiliates(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  source text not null unique,           -- cs:<Checkout の id> または in:<請求書の id>（同じ支払いを二度数えない）
  kind text not null,                    -- subscription / buyout / exam / pdf / report
  course text,
  amount int not null,                   -- お支払い額（円・税込）
  rate_pct numeric not null,
  commission int not null,               -- 報酬（円。小数は切り捨て）
  payment_intent text,
  charge text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'void')),
  available_at timestamptz not null,     -- この時刻を過ぎたら送る
  transfer_id text,
  paid_at timestamptz,
  void_reason text
);
create index if not exists affiliate_sales_aff on public.affiliate_sales (affiliate_id, status);

alter table public.affiliate_settings enable row level security;
alter table public.affiliates enable row level security;
alter table public.affiliate_customers enable row level security;
alter table public.affiliate_sales enable row level security;
revoke all on public.affiliate_settings, public.affiliates, public.affiliate_customers, public.affiliate_sales from anon, authenticated;
grant all on public.affiliate_settings, public.affiliates, public.affiliate_customers, public.affiliate_sales to service_role;

-- パートナーを登録する（SQL Editor で）。ログインのメールが同じ人がいれば、すぐ結びつける。まだ登録していなければ、初めてログインしたときに affiliate_me が結ぶ
create or replace function public.affiliate_add(p_email text, p_code text, p_name text, p_rate numeric default null, p_months int default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare a bigint; u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  insert into affiliates (code, email, name, user_id, rate_pct, months)
    values (upper(trim(p_code)), lower(trim(p_email)), trim(p_name), u, p_rate, p_months)
    on conflict (code) do update set email = excluded.email, name = excluded.name, rate_pct = excluded.rate_pct, months = excluded.months,
      user_id = coalesce(affiliates.user_id, excluded.user_id)
    returning id into a;
  return a;
end $$;
revoke all on function public.affiliate_add(text, text, text, numeric, int) from public, anon, authenticated;

-- コードが使えるか（申し込みの画面で「特典コード」を確かめる。名前だけ返す）
create or replace function public.affiliate_check(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', a.name, 'discount_pct', s.discount_pct)
    from affiliates a, affiliate_settings s where a.code = upper(trim(p_code)) and a.active;
$$;
revoke all on function public.affiliate_check(text) from public;
grant execute on function public.affiliate_check(text) to anon, authenticated;

-- パートナー本人のページ（my/partner/）の数。パートナーでなければ null
create or replace function public.affiliate_me()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a affiliates; s affiliate_settings; em text; r jsonb;
begin
  if uid is null then return null; end if;
  select * into a from affiliates where user_id = uid;
  if not found then
    select email into em from auth.users where id = uid;
    update affiliates set user_id = uid where user_id is null and lower(email) = lower(em) returning * into a;
    if not found then return null; end if;
  end if;
  select * into s from affiliate_settings where id = 1;
  select jsonb_build_object(
    'code', a.code, 'name', a.name, 'active', a.active, 'self_signup', a.self_signup,
    'rate_pct', coalesce(a.rate_pct, s.rate_pct), 'intro_rate_pct', s.intro_rate_pct, 'intro_months', s.intro_months, 'intro_until', s.intro_until, 'months', coalesce(a.months, s.months), 'hold_days', s.hold_days, 'discount_pct', s.discount_pct,
    'account', a.stripe_account is not null, 'payouts_ready', a.payouts_ready,
    -- 人だけの数（first_visits は store.js が人の操作のあとに送る。数え始めより前は使わない）
    'visits_28d', (select count(*) from first_visits f where f.campaign = 'aff-' || lower(a.code) and f.created_at > now() - interval '28 days' and f.created_at >= ops_count_from()),
    'visits', (select count(*) from first_visits f where f.campaign = 'aff-' || lower(a.code) and f.created_at >= ops_count_from()),
    'signups', (select count(*) from progress p where p.key = 'sdb-aff-v1' and p.value ->> 'c' = a.code and ops_counted(p.user_id) and p.user_id <> uid),
    'buyers', (select count(*) from affiliate_customers c where c.affiliate_id = a.id),
    'sales', (select count(*) from affiliate_sales x where x.affiliate_id = a.id and x.status <> 'void'),
    'amount', (select coalesce(sum(amount), 0) from affiliate_sales x where x.affiliate_id = a.id and x.status <> 'void'),
    'pending', (select coalesce(sum(commission), 0) from affiliate_sales x where x.affiliate_id = a.id and x.status = 'pending'),
    'paid', (select coalesce(sum(commission), 0) from affiliate_sales x where x.affiliate_id = a.id and x.status = 'paid'),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'kind', kind, 'amount', amount, 'commission', commission, 'status', status, 'available_at', available_at) order by created_at desc), '[]'::jsonb)
                 from (select * from affiliate_sales x where x.affiliate_id = a.id order by created_at desc limit 30) y)
  ) into r;
  return r;
end $$;
revoke all on function public.affiliate_me() from public, anon;
grant execute on function public.affiliate_me() to authenticated;

-- 2026-12-14（2）：パートナーがウェブで自分で申し込み、その場でリンクとコードを受け取る（佐藤さん「すぐに口座とかをウェブ上で登録して、すぐにアフィリエイトリンクを取得して販売できるように」）
-- auto_approve が true（既定）なら申し込んだその場で使える。承認制にするときは：update affiliate_settings set auto_approve = false;
--   そのときの承認は：update affiliates set active = true where code = '<コード>';
alter table public.affiliate_settings add column if not exists auto_approve boolean not null default true;
alter table public.affiliates add column if not exists site_url text check (site_url is null or char_length(site_url) <= 300);
alter table public.affiliates add column if not exists agreed_at timestamptz;          -- 規約（第14条の9）とPR表示の決まりに同意した時刻
alter table public.affiliates add column if not exists self_signup boolean not null default false;

create or replace function public.affiliate_apply(p_code text, p_name text, p_url text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); em text; c text := upper(trim(coalesce(p_code, ''))); n text := trim(coalesce(p_name, '')); u text := trim(coalesce(p_url, ''));
  auto boolean;
begin
  if uid is null then return jsonb_build_object('error', 'login'); end if;
  if exists (select 1 from affiliates where user_id = uid) then return jsonb_build_object('ok', true, 'already', true); end if;
  if c !~ '^[A-Z0-9]{3,20}$' or c in ('BOOK1M', 'ADMIN', 'TEST', 'FREE', 'SDB', 'SPACIFY') then return jsonb_build_object('error', 'code_bad'); end if;
  if exists (select 1 from affiliates where code = c) then return jsonb_build_object('error', 'code_taken'); end if;
  if char_length(n) < 1 or char_length(n) > 60 then return jsonb_build_object('error', 'name'); end if;
  if u !~* '^https?://[^\s<>"]+$' or char_length(u) > 300 then return jsonb_build_object('error', 'url'); end if;
  select email into em from auth.users where id = uid;
  select auto_approve into auto from affiliate_settings where id = 1;
  insert into affiliates (code, user_id, email, name, site_url, agreed_at, self_signup, active)
    values (c, uid, lower(coalesce(em, '')), n, u, now(), true, coalesce(auto, true));
  return jsonb_build_object('ok', true, 'active', coalesce(auto, true));
exception when unique_violation then
  return jsonb_build_object('error', 'code_taken');
end $$;
revoke all on function public.affiliate_apply(text, text, text) from public, anon;
grant execute on function public.affiliate_apply(text, text, text) to authenticated;
