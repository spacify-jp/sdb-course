-- 独自資格の検定（衛星データビジネス活用検定〔仮〕、衛星データ解析実技検定 基礎級）の申し込み・受験票・合格証（2026-12-08）
-- Supabase の SQL Editor で実行する。何度実行してもよい。schema.sql と courses.sql のあとに実行する。
--
-- ・exam_rounds：試験の回（いつ、いくらで受けられるか）。誰でも読める。運営がここで受付を開け閉めする
-- ・exam_entries：申し込み（人×回で1行）。本人だけが読める。書き込みは Edge Function（exam-checkout / exam-confirm）だけ
-- ・certificates：合格証。本人は自分の分を読める。番号を知っている人は verify_certificate() で確かめられる（一覧は出さない）
--
-- 合否を付けて合格証を出す手順（運営）：
--   update public.exam_entries set status = 'passed', score = 85 where exam_no = 'M1-00001';
--   select public.issue_certificates('marketer-2027s');   -- passed で合格証の無い人に、まとめて合格証を出す

-- 1. 試験の回
create table if not exists public.exam_rounds (
  id text primary key,                         -- 例 marketer-2027s
  cert text not null check (cert in ('marketer', 'analysis')),
  title text not null,                         -- 例 衛星データビジネス活用検定〔仮〕 第1回
  fee integer not null,                        -- 受験料（税込・円）
  prefix text not null,                        -- 受験番号の頭（例 M1）
  window_text text not null default '',        -- 受験期間の案内（決まるまでは「決まりしだいお知らせします」）
  status text not null default 'open' check (status in ('open', 'closed', 'done')),
  created_at timestamptz not null default now()
);
alter table public.exam_rounds enable row level security;
drop policy if exists "exam rounds: anyone reads" on public.exam_rounds;
create policy "exam rounds: anyone reads" on public.exam_rounds for select to anon, authenticated using (true);
grant select on public.exam_rounds to anon, authenticated;
grant all on public.exam_rounds to service_role;

insert into public.exam_rounds (id, cert, title, fee, prefix, window_text) values
  ('marketer-2027s', 'marketer', '衛星データビジネス活用検定〔仮〕 第1回', 5300, 'M1', '2027年夏の予定（3週間の受験期間の中で、好きな日時に受けられます。日程は決まりしだいお知らせします）'),
  ('analysis-2027a', 'analysis', '衛星データ解析実技検定 基礎級 第1回', 9200, 'A1', '日程は決まりしだいお知らせします')
on conflict (id) do nothing;

-- 2. 申し込み
create table if not exists public.exam_entries (
  id uuid primary key default gen_random_uuid(),
  seq bigserial unique,                        -- 受験番号の通し番号
  user_id uuid not null references auth.users (id) on delete cascade,
  round_id text not null references public.exam_rounds (id),
  cert text not null,
  name text not null,                          -- 合格証に載せる名前（漢字など）
  name_en text not null default '',            -- 英語の合格証に載せる名前（ローマ字）
  exam_no text unique,                         -- 受験番号。お支払いが済んだときに付ける
  status text not null default 'pending' check (status in ('pending', 'paid', 'taken', 'passed', 'failed', 'cancelled', 'refunded')),
  score integer,
  amount integer,
  stripe_session_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, round_id)
);
alter table public.exam_entries enable row level security;
drop policy if exists "exam entries: own rows" on public.exam_entries;
create policy "exam entries: own rows" on public.exam_entries for select to authenticated using (user_id = (select auth.uid()));
grant select on public.exam_entries to authenticated;
grant all on public.exam_entries to service_role;
grant usage, select on sequence public.exam_entries_seq_seq to service_role;

-- 2026-12-12 追加：支払いの知らせ（stripe-webhook）で paid にし、受付のメールは非公開のリポジトリの ops/exam/notify.py が送る
alter table public.exam_entries add column if not exists email text;              -- 受付・案内・結果のメールの宛先（支払いのときのアドレス）
alter table public.exam_entries add column if not exists notified_at timestamptz; -- 受付のメールを送った時刻（送るまでは null）

-- 3. 合格証
create table if not exists public.certificates (
  id text primary key,                         -- 合格証の番号（例 SDM-2027-00001）
  entry_id uuid unique references public.exam_entries (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  cert text not null,
  title text not null,                         -- 資格の名前（例 衛星データビジネス活用〔仮〕）
  title_en text not null,
  name text not null,
  name_en text not null default '',
  issued_on date not null default (now() at time zone 'Asia/Tokyo')::date,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.certificates enable row level security;
drop policy if exists "certificates: own rows" on public.certificates;
create policy "certificates: own rows" on public.certificates for select to authenticated using (user_id = (select auth.uid()));
grant select on public.certificates to authenticated;
grant all on public.certificates to service_role;

-- 番号を知っている人が、合格証が本物かを確かめる（一覧は出さない）
create or replace function public.verify_certificate(p_id text)
returns table (id text, cert text, title text, title_en text, name text, name_en text, issued_on date, revoked boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.cert, c.title, c.title_en, c.name, c.name_en, c.issued_on, c.revoked
  from public.certificates c where c.id = upper(trim(p_id));
$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- 合格（passed）で、まだ合格証の無い人に、合格証を出す。運営が SQL Editor から実行する
create or replace function public.issue_certificates(p_round text)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0; pre text; t text; te text; y text; k integer;
begin
  for r in select e.* from public.exam_entries e
           where e.round_id = p_round and e.status = 'passed'
             and not exists (select 1 from public.certificates c where c.entry_id = e.id)
           order by e.seq loop
    if r.cert = 'marketer' then pre := 'SDM'; t := '衛星データビジネス活用〔仮〕'; te := 'Satellite Data Business Application (provisional)';
    else pre := 'SDA'; t := '衛星データ解析実技検定 基礎級'; te := 'Satellite Data Analysis Practical Certification, Basic Level'; end if;
    y := to_char(now() at time zone 'Asia/Tokyo', 'YYYY');
    select count(*) + 1 into k from public.certificates where id like pre || '-' || y || '-%';
    insert into public.certificates (id, entry_id, user_id, cert, title, title_en, name, name_en)
      values (pre || '-' || y || '-' || lpad(k::text, 5, '0'), r.id, r.user_id, r.cert, t, te, r.name, r.name_en);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.issue_certificates(text) from public, anon, authenticated;
