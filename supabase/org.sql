-- 法人ライセンス（Supabase の SQL Editor で実行する。何度実行してもよい）。courses.sql のあとに実行する。
-- ・法人（orgs）は運営者が作る（お見積り → お支払いの確認のあと、下の「法人を作る例」を実行する）
-- ・担当者（admin_email のメールアドレスでログインした人）が、学習ページの「法人の受講者」（my/org/）で、席の数まで受講者を足す・外す
-- ・受講者は、subscriptions に plan='org' の行を入れて会員にする（is_member_of はそのまま使える）。期限は orgs.ends_at
-- ・まだログインしたことのない受講者は「待ち」にしておき、初めてログインしたときに会員になる
-- ・担当者は、受講者の進み具合（終えたステップの数、最後に学んだ日、模擬試験の最高点）を見られる。受講者の学習ページにも、そのことを示す
create table if not exists public.orgs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null,
  course text not null default 'sdb',
  seats int not null check (seats > 0),
  ends_at timestamptz not null,
  admin_email text not null
);
create table if not exists public.org_seats (
  org_id bigint not null references public.orgs(id) on delete cascade,
  email text not null check (email = lower(email) and email like '%_@_%'),
  user_id uuid references auth.users(id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (org_id, email)
);
alter table public.orgs enable row level security;
alter table public.org_seats enable row level security;
revoke all on public.orgs, public.org_seats from anon, authenticated;
grant all on public.orgs, public.org_seats to service_role;

create or replace function public._my_email() returns text language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = (select auth.uid());
$$;
revoke execute on function public._my_email() from public, anon, authenticated;

-- 受講者の会員の行を、法人の期限に合わせて入れる（本人が個人で契約していれば、そちらを優先して触らない）
create or replace function public._org_grant(p_org bigint, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orgs;
begin
  select * into o from public.orgs where id = p_org;
  insert into public.subscriptions (user_id, course, status, plan, current_period_end, updated_at)
  values (p_user, o.course, 'active', 'org', o.ends_at, now())
  on conflict (user_id, course) do update set status = 'active', plan = 'org', current_period_end = excluded.current_period_end, updated_at = now()
  where public.subscriptions.plan = 'org' or public.subscriptions.status not in ('active', 'trialing', 'past_due');
end $$;
revoke execute on function public._org_grant(bigint, uuid) from public, anon, authenticated;

-- 担当者の法人の一覧
create or replace function public.org_mine() returns table (id bigint, name text, course text, seats int, used int, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, o.course, o.seats, (select count(*)::int from public.org_seats s where s.org_id = o.id), o.ends_at
  from public.orgs o where lower(o.admin_email) = public._my_email() order by o.id;
$$;
revoke execute on function public.org_mine() from public, anon;
grant execute on function public.org_mine() to authenticated;

-- 受講者を足す（担当者だけ。席の数まで）
create or replace function public.org_add(p_org bigint, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orgs; e text := lower(trim(p_email)); u uuid; n int;
begin
  select * into o from public.orgs where id = p_org and lower(admin_email) = public._my_email();
  if o.id is null then return 'not_admin'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return 'bad_email'; end if;
  if exists (select 1 from public.org_seats where org_id = p_org and email = e) then return 'already'; end if;
  select count(*) into n from public.org_seats where org_id = p_org;
  if n >= o.seats then return 'full'; end if;
  select id into u from auth.users where lower(email) = e;
  insert into public.org_seats (org_id, email, user_id) values (p_org, e, u);
  if u is not null and o.ends_at > now() then perform public._org_grant(p_org, u); end if;
  return case when u is null then 'pending' else 'ok' end;
end $$;
revoke execute on function public.org_add(bigint, text) from public, anon;
grant execute on function public.org_add(bigint, text) to authenticated;

-- 受講者を外す（担当者だけ。法人の会員の行だけを消す。個人の契約には触らない）
create or replace function public.org_remove(p_org bigint, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orgs; s public.org_seats;
begin
  select * into o from public.orgs where id = p_org and lower(admin_email) = public._my_email();
  if o.id is null then return 'not_admin'; end if;
  delete from public.org_seats where org_id = p_org and email = lower(trim(p_email)) returning * into s;
  if s.email is null then return 'none'; end if;
  if s.user_id is not null and not exists (
      select 1 from public.org_seats x join public.orgs y on y.id = x.org_id
      where x.user_id = s.user_id and y.course = o.course and y.ends_at > now()) then
    delete from public.subscriptions where user_id = s.user_id and course = o.course and plan = 'org';
  end if;
  return 'ok';
end $$;
revoke execute on function public.org_remove(bigint, text) from public, anon;
grant execute on function public.org_remove(bigint, text) to authenticated;

-- 受講者の進み具合（担当者だけ）。学習の中身（解答、ノート、メモ）は見せず、数だけ
-- 2026-12-18 から SD認定の合格（取り消していない合格証の名前と番号）も返す。研修の修了の条件に使えるように（佐藤さんの決定「独自資格に軸足を置く」）
-- 不合格や受験したかどうかは返さない。返す列を変えたので、作り直す前に消す（exams.sql のあとに実行する）
drop function if exists public.org_progress(bigint);
create or replace function public.org_progress(p_org bigint)
returns table (email text, joined boolean, steps int, last_day text, best_mock int, sd_cert text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.orgs where id = p_org and lower(admin_email) = public._my_email()) then return; end if;
  return query
  select s.email, s.user_id is not null,
    coalesce((select sum((select count(*) from jsonb_each(coalesce(p.value -> 'done', '{}'::jsonb)) d where d.value = 'true'::jsonb))::int
              from public.progress p where p.user_id = s.user_id and p.key like 'sdb-prep-ch%'), 0),
    (select max(k) from public.progress p, jsonb_object_keys(coalesce(p.value -> 'days', '{}'::jsonb)) k where p.user_id = s.user_id and p.key = 'sdb-focus-v1'),
    (select max((v.value ->> 'n')::int) from public.progress p, jsonb_each(case when jsonb_typeof(p.value) = 'object' then p.value else '{}'::jsonb end) v
      where p.user_id = s.user_id and p.key = 'sdb-mock-v1' and jsonb_typeof(v.value) = 'object' and (v.value ->> 'n') ~ '^\d+$'),
    (select string_agg(c.title || '（' || c.id || '）', '、' order by c.issued_on) from public.certificates c
      where c.user_id = s.user_id and s.user_id is not null and not c.revoked)
  from public.org_seats s where s.org_id = p_org order by s.added_at;
end $$;
revoke execute on function public.org_progress(bigint) from public, anon;
grant execute on function public.org_progress(bigint) to authenticated;

-- 受講者本人：法人の受講者として登録されているか（学習ページで「担当者が進み具合を見られます」と示す）
create or replace function public.org_seat_of_me() returns table (name text, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.name, o.ends_at from public.org_seats s join public.orgs o on o.id = s.org_id
  where s.user_id = (select auth.uid()) and o.ends_at > now();
$$;
revoke execute on function public.org_seat_of_me() from public, anon;
grant execute on function public.org_seat_of_me() to authenticated;

-- 初めてログインした受講者を、待ちから会員にする
create or replace function public._org_on_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select s.org_id from public.org_seats s join public.orgs o on o.id = s.org_id
           where s.email = lower(new.email) and s.user_id is null and o.ends_at > now() loop
    update public.org_seats set user_id = new.id where org_id = r.org_id and email = lower(new.email);
    perform public._org_grant(r.org_id, new.id);
  end loop;
  return new;
end $$;
revoke execute on function public._org_on_profile() from public, anon, authenticated;
drop trigger if exists org_on_profile on public.profiles;
create trigger org_on_profile after insert on public.profiles for each row execute function public._org_on_profile();

-- 法人を作る例（運営者が実行する。お支払いの確認のあと）：
-- insert into public.orgs (name, course, seats, ends_at, admin_email) values ('〇〇株式会社', 'sdb', 10, '2027-12-31', 'tantou@example.co.jp');
-- 期限を延ばす例（受講者の会員の期限も合わせる）：
-- update public.orgs set ends_at = '2028-12-31' where id = 1;
-- update public.subscriptions s set current_period_end = '2028-12-31' from public.org_seats x where x.org_id = 1 and x.user_id = s.user_id and s.plan = 'org';
