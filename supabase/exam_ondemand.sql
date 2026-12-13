-- 独自資格の本試験を「いつでも受験・運営の手なし」で開く（2026-12-13 佐藤さんの決定）
-- Supabase の SQL Editor で実行する。何度実行してもよい。exams.sql と exam_live.sql のあとに実行する。
--
-- 受け方：申し込んで払うと、1時間ほどで受験コードがメールで届く（exam_issue_codes と非公開のリポジトリの notify.py）。
--   申し込んだ日から14日以内なら、平日も土日もいつでも始められる（始めてから90分）。
-- 回：毎日1つ「その日の申し込みの回」を作る（id は <講座>-dYYYYMMDD）。starts_at はその日の0時、ends_at は14日後の終わり、
--   apply_until はその日の終わり。exam_live.sql の関数（コード・開始・採点）はそのまま使う。
-- 合否：exam_auto_decide() が、提出された受験を自動で判定する。
--   ・合格点（exam_auto.pass_score、社外秘）以上なら合格にし、合格証をすぐ出す。結果のメールは notify.py
--   ・印（画面を離れた・全画面の解除・コピーが合わせて flag_events 回以上、または次の答えまで gap_sec 秒以上空いたことが gap_flag 回以上。
--     判定の画面 exam/desk/ の印と同じ）が付いたら判定せず、無料の受け直しの申し込みを1つ作る。受け直しでも印が付いたら不合格
-- 問題：exam_auto_items() が、答えが min_n 人以上たまった問題のうち、正答率が極端なもの・できる人ほど間違えるものを出題から外す（status=review）
-- 呼ぶのは非公開のリポジトリの ops/exam/auto.py（1時間おき）。ひな形の値（分野ごとの問題数と合格点）は、そちらの ops/exam/auto.json（社外秘）から入る
-- 公開してよい値（ビジネス活用）：いつでも受験（申し込んだ日から14日以内）、60問・90分、受験料1,000円

-- 1. 回と申し込みの列
alter table public.exam_rounds add column if not exists apply_until timestamptz;            -- 申し込みの締切
alter table public.exam_rounds add column if not exists auto boolean not null default false;  -- いつでも受験の回（合否を自動で出す）
alter table public.exam_entries add column if not exists retake_of uuid references public.exam_entries (id);  -- 無料の受け直しのもとの申し込み
alter table public.exam_entries add column if not exists auto_note text;                     -- 自動の判定のメモ（retake＝印で受け直し、flagged_twice＝受け直しでも印）
alter table public.exam_entries add column if not exists retake_notified_at timestamptz;     -- 受け直しの案内のメールを送った時刻

-- 2. いつでも受験のひな形（非公開。分野ごとの問題数と合格点を含む）
drop table if exists public.exam_weekly;   -- 前の案（毎週の回）の表。使っていない
create table if not exists public.exam_auto (
  cert text primary key check (cert in ('marketer', 'analysis')),
  enabled boolean not null default true,
  title_base text not null,                     -- 例 衛星データビジネス活用検定〔仮〕
  prefix text not null,                         -- 受験番号の頭の1文字（例 M → M261213-00012）
  window_days integer not null default 14,      -- 申し込んだ日から何日のあいだに始めればよいか
  minutes integer not null,                     -- 試験時間（分）
  n_items integer not null,                     -- 問題数（公開する）
  fee integer not null,                         -- 受験料（税込・円）
  blueprint jsonb not null,                     -- 分野ごとの問題数（exam_round_plans に写す）
  pass_score integer not null,                  -- 合格点
  flag_events integer not null default 5,       -- 印：操作の記録の回数
  gap_sec integer not null default 240,         -- 印：次の答えまでの間（秒）
  gap_flag integer not null default 3,          -- 印：その間が空いた回数
  min_n integer not null default 30,            -- 問題の自動の見直し：答えた人数がこの数から
  updated_at timestamptz not null default now()
);
alter table public.exam_auto add column if not exists n_try integer not null default 0;  -- まぜる試しの問題の数（採点しない。exam_round_plans に写す）
alter table public.exam_auto enable row level security;
revoke all on public.exam_auto from anon, authenticated;
grant all on public.exam_auto to service_role;

-- 3. その日と次の日の回を作り、締切を過ぎた回を閉じる
create or replace function public.exam_open_daily(p_days integer default 2)
returns integer
language plpgsql security definer set search_path = '' as $$
declare w record; d date; day0 date := (now() at time zone 'Asia/Tokyo')::date; st timestamptz; rid text; made integer := 0; i integer;
begin
  update public.exam_rounds set status = 'closed'
   where status = 'open' and apply_until is not null and now() > apply_until;
  for w in select * from public.exam_auto where enabled loop
    for i in 0 .. greatest(p_days, 1) - 1 loop
      d := day0 + i;
      st := d::timestamp at time zone 'Asia/Tokyo';
      rid := w.cert || '-d' || to_char(d, 'YYYYMMDD');
      insert into public.exam_rounds (id, cert, title, fee, prefix, window_text, status, starts_at, ends_at, minutes, n_items, apply_until, auto)
      values (rid, w.cert, w.title_base || '（' || to_char(d, 'FMMM"月"FMDD"日"') || 'のお申し込み）', w.fee, w.prefix || to_char(d, 'YYMMDD'),
              'お申し込みの日から' || w.window_days || '日以内（' || to_char(d + w.window_days, 'FMMM"月"FMDD"日"')
                || 'まで）の好きなときに始められます。始めてから' || w.minutes || '分',
              'open', st, (d + w.window_days + 1)::timestamp at time zone 'Asia/Tokyo', w.minutes, w.n_items,
              (d + 1)::timestamp at time zone 'Asia/Tokyo', true)
      on conflict (id) do nothing;
      if found then
        made := made + 1;
        insert into public.exam_round_plans (round_id, blueprint, pass_score, n_try) values (rid, w.blueprint, w.pass_score, w.n_try)
        on conflict (round_id) do nothing;
      end if;
    end loop;
  end loop;
  return made;
end $$;
revoke all on function public.exam_open_daily(integer) from public, anon, authenticated;
grant execute on function public.exam_open_daily(integer) to service_role;

-- 4. 印（判定の画面 exam/desk/ と同じ決まり）
create or replace function public.exam_flagged(p_sitting uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare s record; w record; nev integer; ngap integer := 0; prev timestamptz; t timestamptz;
begin
  select x.*, r.cert into s from public.exam_sittings x join public.exam_rounds r on r.id = x.round_id where x.id = p_sitting;
  select * into w from public.exam_auto where cert = s.cert;
  if w.cert is null then return false; end if;
  nev := coalesce((s.events ->> 'blur')::int, 0) + coalesce((s.events ->> 'fullscreen_exit')::int, 0) + coalesce((s.events ->> 'copy')::int, 0);
  prev := s.started_at;
  for t in select v::text::timestamptz from jsonb_each_text(s.answer_at) as a(k, v) order by 1 loop
    if extract(epoch from (t - prev)) >= w.gap_sec then ngap := ngap + 1; end if;
    prev := t;
  end loop;
  return nev >= w.flag_events or ngap >= w.gap_flag;
end $$;
revoke all on function public.exam_flagged(uuid) from public, anon, authenticated;
grant execute on function public.exam_flagged(uuid) to service_role;

-- 5. 提出された受験を自動で判定する（いつでも受験の回だけ）。戻り値は判定した数
create or replace function public.exam_auto_decide()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; pl record; sc integer; np integer := 0; nf integer := 0; nr integer := 0; rid text; ne uuid; nseq bigint; rounds text[] := '{}';
begin
  perform public.exam_grade_expired();   -- 時間切れのまま閉じられた受験も採点しておく
  perform public.exam_open_daily(2);
  for r in select s.id as sid, s.score, s.items, e.*, x.prefix as rprefix
             from public.exam_sittings s
             join public.exam_entries e on e.id = s.entry_id
             join public.exam_rounds x on x.id = s.round_id
            where x.auto and s.finished_at is not null and s.score is not null
              and e.status = 'taken' and e.decided_at is null
            order by s.finished_at
            for update of e loop
    if public.exam_flagged(r.sid) then
      if r.retake_of is not null then
        -- 受け直しでも印：不合格にする
        update public.exam_entries set status = 'failed', score = r.score, auto_note = 'flagged_twice', decided_at = now(), updated_at = now() where id = r.id;
        nf := nf + 1;
      else
        -- 判定しないで、無料の受け直しを1つ作る（今日の回。同じ回に申し込みがあれば明日の回）
        update public.exam_entries set status = 'cancelled', auto_note = 'retake', decided_at = now(), updated_at = now() where id = r.id;
        select id into rid from public.exam_rounds
         where cert = r.cert and auto and status = 'open' and now() >= starts_at and now() < apply_until
           and not exists (select 1 from public.exam_entries y where y.round_id = exam_rounds.id and y.user_id = r.user_id)
         order by starts_at limit 1;
        if rid is null then
          select id into rid from public.exam_rounds
           where cert = r.cert and auto and starts_at > now()
             and not exists (select 1 from public.exam_entries y where y.round_id = exam_rounds.id and y.user_id = r.user_id)
           order by starts_at limit 1;
        end if;
        if rid is not null then
          insert into public.exam_entries (user_id, round_id, cert, name, name_en, status, amount, paid_at, email, retake_of, notified_at)
          values (r.user_id, rid, r.cert, r.name, r.name_en, 'paid', 0, now(), r.email, r.id, now())
          returning id, exam_entries.seq into ne, nseq;
          update public.exam_entries set exam_no = (select prefix from public.exam_rounds where id = rid) || '-' || lpad(nseq::text, 5, '0') where id = ne;
        end if;
        nr := nr + 1;
      end if;
    else
      select * into pl from public.exam_round_plans where round_id = r.round_id;
      sc := r.score + coalesce((select count(*) from jsonb_array_elements(r.items) x
              where x ->> 'id' = any(coalesce(pl.void_items, '{}')) and not public.exam_item_ok(r.sid, x ->> 'id')), 0);
      update public.exam_entries set score = sc, status = case when sc >= pl.pass_score then 'passed' else 'failed' end, decided_at = now(), updated_at = now() where id = r.id;
      if sc >= pl.pass_score then np := np + 1; rounds := array_append(rounds, r.round_id); else nf := nf + 1; end if;
    end if;
  end loop;
  perform public.issue_certificates(x) from unnest(array(select distinct unnest(rounds))) as x;
  return jsonb_build_object('passed', np, 'failed', nf, 'retake', nr);
end $$;
revoke all on function public.exam_auto_decide() from public, anon, authenticated;
grant execute on function public.exam_auto_decide() to service_role;

-- 6. 受け直しの案内のメールを送る相手（notify.py ではなく auto.py が送り、retake_notified_at を入れる）
create or replace function public.exam_retake_mail()
returns table (entry uuid, old_entry uuid, email text, name text, exam_no text, title text, window_text text)
language sql stable security definer set search_path = '' as $$
  select n.id, o.id, n.email, n.name, n.exam_no, r.title, r.window_text
    from public.exam_entries o
    join public.exam_entries n on n.retake_of = o.id
    join public.exam_rounds r on r.id = n.round_id
   where o.auto_note = 'retake' and o.retake_notified_at is null and n.email is not null;
$$;
revoke all on function public.exam_retake_mail() from public, anon, authenticated;
grant execute on function public.exam_retake_mail() to service_role;

-- 7. 問題の自動の見直し：答えた人数が min_n 以上の問題のうち、正答率が5%未満・97%超、
--    または正解した人の点（その問題を除く）が、間違えた人より低い問題を、出題から外す（status=review）。戻り値は外した数
--    試しの問題（status=try。採点しない）も同じ決まりで見て、外す問題は review にする。よい問題を live にするのは非公開のリポジトリの台帳
--    （try の問題は点に入っていないので、「その問題を除く」の -1 はしない）
create or replace function public.exam_auto_items()
returns integer language plpgsql security definer set search_path = '' as $$
declare w record; it record; n integer; p numeric; m_ok numeric; m_ng numeric; out integer := 0;
begin
  for w in select * from public.exam_auto where enabled loop
    for it in select i.id, i.status from public.exam_items i where i.cert = w.cert and i.status in ('live', 'try') loop
      select count(*),
             avg(case when public.exam_item_ok(s.id, it.id) then 1.0 else 0.0 end),
             avg(case when public.exam_item_ok(s.id, it.id) then s.score - (case when it.status = 'live' then 1 else 0 end) end),
             avg(case when not public.exam_item_ok(s.id, it.id) then s.score end)
        into n, p, m_ok, m_ng
        from public.exam_sittings s join public.exam_rounds r on r.id = s.round_id
       where r.cert = w.cert and r.auto and s.score is not null and s.items @> jsonb_build_array(jsonb_build_object('id', it.id));
      if n >= w.min_n and (p < 0.05 or p > 0.97 or (m_ok is not null and m_ng is not null and m_ok < m_ng)) then
        update public.exam_items set status = 'review', auto_review_at = now(), updated_at = now() where id = it.id;
        out := out + 1;
      end if;
    end loop;
  end loop;
  return out;
end $$;
revoke all on function public.exam_auto_items() from public, anon, authenticated;
grant execute on function public.exam_auto_items() to service_role;

-- 8. 前の「第1回（2027年夏の予定・5,300円）」と、前の案の毎週の回は、支払った人がいなければ受付を閉じる
update public.exam_rounds r set status = 'closed'
 where r.cert = 'marketer' and r.status = 'open' and not r.auto
   and not exists (select 1 from public.exam_entries e where e.round_id = r.id and e.status <> 'pending');

-- 9. 最初の回は、ops/exam/auto.py が作る（GitHub の Actions の exam-auto を手で動かしてもよい）
