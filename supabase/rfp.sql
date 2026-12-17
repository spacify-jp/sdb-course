-- 衛星データの要件の相談（RFI・RFP）の受け口（2026-12-16 佐藤さんの依頼）。Supabase の SQL Editor で実行する。何度実行してもよい。
--
-- 流れ：法人の方へ（business/）→ 要件の相談（business/rfp/。scripts/rfp.py、assets/rfp.js）で6つのステップを入れて送る
--   → この表に入る（書き込むだけで読めない）
--   → 同じ内容のまとめが support_tickets（kind=business）にも入るので、受け付けのメールと佐藤さん確認の流れは今までどおり（ops/support/）
--   → 当社が要件を整え、合いそうな解析事業者に取り次ぐ
-- ステップ1（会社名・部署・担当者・連絡先）は受注側に見せない。受注側に渡すのは data（ステップ2〜6）と aoi だけで、
-- 社名は disclose（hide 伏せる / on_award 確定時に開示 / ok 開示可）のとおりにする。
-- この表を作る前にフォームから送られたものも、support_tickets のまとめで受け取れる（この表への書き込みが失敗しても送信は止めない）。
create table if not exists public.rfp_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  company text check (char_length(company) between 1 and 200),
  dept text check (char_length(dept) <= 200),
  contact_name text check (char_length(contact_name) between 1 and 100),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 200),
  tel text check (char_length(tel) <= 40),
  industry text check (char_length(industry) <= 100),
  disclose text not null default 'hide' check (disclose in ('hide', 'on_award', 'ok')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 60000),   -- ステップ2〜6（受注側に渡す中身）
  aoi jsonb check (aoi is null or (jsonb_typeof(aoi) = 'object' and pg_column_size(aoi) <= 300000)), -- 対象の範囲（GeoJSON の FeatureCollection）
  page text check (char_length(page) <= 300),
  status text not null default 'new',    -- new / reviewing / sent_to_vendors / closed
  memo text                              -- 運営のメモ（取り次いだ先など）
);
alter table public.rfp_requests enable row level security;
revoke all on public.rfp_requests from anon, authenticated;
grant insert (company, dept, contact_name, contact_email, tel, industry, disclose, data, aoi, page) on public.rfp_requests to anon, authenticated;
grant all on public.rfp_requests to service_role;
drop policy if exists "要件の相談を送る" on public.rfp_requests;
create policy "要件の相談を送る" on public.rfp_requests for insert to anon, authenticated with check (status = 'new');
create index if not exists rfp_requests_status_idx on public.rfp_requests (status);
-- 2026-12-17 佐藤さんの決定：会社名・担当者のお名前は任意にした（メールアドレスと社名の開示の扱いだけ必須）
alter table public.rfp_requests alter column company drop not null;
alter table public.rfp_requests alter column contact_name drop not null;
alter table public.rfp_requests drop constraint if exists rfp_requests_company_check;
alter table public.rfp_requests add constraint rfp_requests_company_check check (company is null or char_length(company) between 1 and 200);
alter table public.rfp_requests drop constraint if exists rfp_requests_contact_name_check;
alter table public.rfp_requests add constraint rfp_requests_contact_name_check check (contact_name is null or char_length(contact_name) between 1 and 100);
