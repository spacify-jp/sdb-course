-- PDF版（検定対策講座の本のPDF。1,980円の買い切り）の注文と受け渡し（2026-12-08）。Supabase の SQL Editor で実行する。何度実行してもよい
-- 流れ：ログインした人が shop/pdf/ で申し込む（stripe-checkout、course=pdf・plan=buyout）→ 支払いの知らせで stripe-webhook が pdf_orders に入れる
--       → 非公開のリポジトリの GitHub Actions（1時間おき）が「○○様 専用・注文番号」の透かしを入れ、Storage の pdf-orders/<user_id>/<注文番号>.pdf に置き、
--         期限つきの URL をメールで送る → 本人は shop/pdf/ からいつでも取り直せる（自分のフォルダだけ読める）
create table if not exists public.pdf_orders (
  id bigint generated always as identity primary key,
  order_no text not null unique,                    -- 注文番号（例 P-20261208-1A2B3C）
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  name text not null check (char_length(name) between 1 and 40),   -- 透かしに入れるお名前
  item text not null default 'sdb_pdf',
  amount integer not null,
  stripe_session text unique,
  status text not null default 'pending' check (status in ('pending','sent','failed','refunded')),
  file_path text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.pdf_orders enable row level security;
revoke all on public.pdf_orders from anon, authenticated;
grant select (order_no, item, status, file_path, sent_at, created_at, name) on public.pdf_orders to authenticated;
grant all on public.pdf_orders to service_role;
drop policy if exists "pdf_orders_self" on public.pdf_orders;
create policy "pdf_orders_self" on public.pdf_orders for select to authenticated using (user_id = (select auth.uid()));

-- 受け渡しの置き場（公開しない）。本人は自分のフォルダ（<user_id>/）のファイルだけ読める
insert into storage.buckets (id, name, public) values ('pdf-orders', 'pdf-orders', false) on conflict (id) do nothing;
drop policy if exists "pdf_orders_own_files" on storage.objects;
create policy "pdf_orders_own_files" on storage.objects for select to authenticated
  using (bucket_id = 'pdf-orders' and (storage.foldername(name))[1] = (select auth.uid())::text);
