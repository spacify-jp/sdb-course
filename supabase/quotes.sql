-- 法人向けの見積り依頼の受け口（Supabase の SQL Editor で実行する。何度実行してもよい）
-- サイトのフォームは書き込むだけ（読めない）。読むのは非公開のリポジトリの定期処理（secret key）だけ
create table if not exists public.quote_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  company text not null check (char_length(company) between 1 and 200),
  org_type text not null default 'company' check (org_type in ('company','municipality','university','kosen','other')),
  contact_name text check (char_length(contact_name) <= 100),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 200),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 10),
  payment text not null default 'invoice' check (payment in ('card','invoice')),
  message text check (char_length(message) <= 4000),
  status text not null default 'new',        -- new / sent / owner / declined / error
  result jsonb,
  processed_at timestamptz
);
alter table public.quote_requests enable row level security;
revoke all on public.quote_requests from anon, authenticated;
grant insert (company, org_type, contact_name, contact_email, items, payment, message) on public.quote_requests to anon, authenticated;
grant all on public.quote_requests to service_role;
drop policy if exists "見積り依頼を送る" on public.quote_requests;
create policy "見積り依頼を送る" on public.quote_requests for insert to anon, authenticated with check (status = 'new');
