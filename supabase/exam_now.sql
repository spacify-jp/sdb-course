-- いつでも受験を、GitHub の定期実行の遅れに左右されないようにする（2026-12-15）
-- exam_live.sql・exam_ondemand.sql のあとに、Supabase の SQL Editor で実行する（何度実行してもよい）
--
-- わけ：受験コードを付ける exam_issue_codes()、その日の回を作る exam_open_daily()、合否を出す exam_auto_decide() は、
-- 非公開のリポジトリの GitHub Actions（1時間おきの予定）から呼んでいたが、実際には半日以上あくことが多い
-- （12/13〜12/14 の記録：exam-notify は 15時間・13時間あき、exam-auto の予定どおりの実行は2日で1回）。
-- 「お支払いのあと1時間ほどで受験コード」「提出のあと1時間ほどで合否」が守れないので、
--   1. 受験コードは、本人が受験票（my/exams/）を開いたときにその場で付けて見せる（exam_my_code）。メールは今までどおり notify.py が送る
--   2. 回づくりと合否は、データベースの中の定期実行（pg_cron）で10分ごとに動かす。GitHub の ops/exam/auto.py は、そのまま残してよい（重ねて呼んでも同じ結果）

-- 1. 本人の受験コード（いつでも受験の回だけ。支払い済みで、受験期間が終わっていないもの）
create or replace function public.exam_my_code(p_entry uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare e record; c text;
begin
  if auth.uid() is null then return null; end if;
  select x.id, x.access_code into e
    from public.exam_entries x join public.exam_rounds r on r.id = x.round_id
   where x.id = p_entry and x.user_id = auth.uid() and x.status = 'paid'
     and r.auto and r.starts_at is not null and r.ends_at > now()
   for update of x;
  if not found then return null; end if;
  if e.access_code is not null then return e.access_code; end if;
  loop
    c := public.exam_new_code();
    exit when not exists (select 1 from public.exam_entries where access_code = c);
  end loop;
  update public.exam_entries set access_code = c, updated_at = now() where id = e.id;
  return c;   -- code_sent_at は空のまま。notify.py が次に動いたとき、同じコードをメールでも送る
end $$;
revoke all on function public.exam_my_code(uuid) from public, anon;
grant execute on function public.exam_my_code(uuid) to authenticated;

-- 1-2. メール用にコードを付ける exam_issue_codes も、受験票で先に付いたコードを上書きしないようにする（exam_live.sql と同じ中身）
create or replace function public.exam_issue_codes()
returns table (entry uuid, email text, name text, exam_no text, code text, title text, starts_at timestamptz, ends_at timestamptz, minutes integer)
language plpgsql security definer set search_path = '' as $$
declare e record; c text;
begin
  for e in select x.id from public.exam_entries x join public.exam_rounds r on r.id = x.round_id
            where x.status = 'paid' and x.access_code is null and r.starts_at is not null
              and r.starts_at <= now() + interval '2 days' and r.ends_at > now() loop
    loop
      c := public.exam_new_code();
      exit when not exists (select 1 from public.exam_entries where access_code = c);
    end loop;
    update public.exam_entries set access_code = c where id = e.id and access_code is null;   -- 受験票で先に付いたコードを上書きしない（exam_now.sql）
  end loop;
  return query select x.id, x.email, x.name, x.exam_no, x.access_code, r.title, r.starts_at, r.ends_at, r.minutes
    from public.exam_entries x join public.exam_rounds r on r.id = x.round_id
   where x.status = 'paid' and x.access_code is not null and x.code_sent_at is null and r.ends_at > now();
end $$;
revoke all on function public.exam_issue_codes() from public, anon, authenticated;
grant execute on function public.exam_issue_codes() to service_role;

-- 2. データベースの中の定期実行（Supabase の Integrations → Cron と同じもの）
create extension if not exists pg_cron with schema pg_catalog;

-- その日と次の日の回づくり（exam_open_daily）、時間切れの採点、合否と合格証（exam_auto_decide の中で全部する）
select cron.schedule('exam-auto-decide', '*/10 * * * *', $$select public.exam_auto_decide()$$);

-- 止めるとき：select cron.unschedule('exam-auto-decide');
-- 動いたかを見るとき：select status, start_time, return_message from cron.job_run_details order by start_time desc limit 10;
