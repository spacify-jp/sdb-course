-- 営業の最初の連絡の配信停止（Supabase の SQL Editor で実行する。何度実行してもよい）
-- メールの「今後のご連絡を止める」のリンクから、そのメールの番号（token）だけを書き込む。メールアドレスは持たない。
-- 読むのは非公開のリポジトリの送信処理（secret key）だけ。送る前に必ずこの表を確かめる。
create table if not exists public.sales_optout (
  token uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.sales_optout enable row level security;
revoke all on public.sales_optout from anon, authenticated;
grant all on public.sales_optout to service_role;

create or replace function public.sales_stop(t uuid) returns boolean
language sql security definer set search_path = public as $$
  insert into public.sales_optout(token) values (t) on conflict do nothing returning true;
$$;
revoke all on function public.sales_stop(uuid) from public;
grant execute on function public.sales_stop(uuid) to anon, authenticated;
