-- 友だちの紹介（Supabase の SQL Editor で実行する。何度実行してもよい）
-- 会員でもそうでなくても、ログインした人は自分の紹介の番号（ref_code）を持てる。
-- 紹介のリンクから初めて申し込んだ人は、初回のお支払いが560円引き（Stripe のクーポン）。
-- 紹介した人には、Stripe の残高に560円分を足す（次の請求から引かれる）。会員でないときは、会員になったときに足す。
-- 書き込みは Stripe の知らせを受けるプログラム（service_role）だけ。本人は自分が紹介した件数を読める。
alter table public.profiles add column if not exists ref_code text unique;

create table if not exists public.referrals (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  referrer uuid not null references auth.users(id) on delete cascade,
  referred uuid not null unique references auth.users(id) on delete cascade,
  course text not null,
  credited boolean not null default false,
  credited_at timestamptz
);
alter table public.referrals enable row level security;
revoke all on public.referrals from anon, authenticated;
grant select on public.referrals to authenticated;
grant all on public.referrals to service_role;
drop policy if exists "本人が紹介した件を読む" on public.referrals;
create policy "本人が紹介した件を読む" on public.referrals for select to authenticated using ((select auth.uid()) = referrer);

-- 自分の紹介の番号（無ければ作る）。8文字の英数字
create or replace function public.my_ref_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text; uid uuid := auth.uid();
begin
  if uid is null then return null; end if;
  select ref_code into c from profiles where id = uid;
  if c is not null then return c; end if;
  loop
    c := substr(md5(random()::text || clock_timestamp()::text), 1, 8);
    begin
      update profiles set ref_code = c where id = uid and ref_code is null;
      if not found then
        insert into profiles (id, ref_code) values (uid, c) on conflict (id) do nothing;
      end if;
      select ref_code into c from profiles where id = uid;
      exit;
    exception when unique_violation then
      -- 同じ番号があった。作り直す
    end;
  end loop;
  return c;
end $$;
revoke all on function public.my_ref_code() from public, anon;
grant execute on function public.my_ref_code() to authenticated;
