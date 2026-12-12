-- 独自資格の本試験を毎週開く（2026-12-13。佐藤さんの案「毎週開催・受験料1,000円・申し込んだ人だけが入れる」）
-- Supabase の SQL Editor で実行する。何度実行してもよい。exams.sql と exam_live.sql のあとに実行する。
--
-- ・exam_weekly：講座ごとの「毎週の回」のひな形（曜日・時刻・受験料・問題数など）。非公開
-- ・exam_rounds.apply_until：申し込みの締切。締切を過ぎた回は exam_open_weekly() が閉じる
-- ・exam_open_weekly()：これから p_weeks 週ぶんの回を作り（同じ回は作り直さない）、締切を過ぎた回を閉じる。
--   非公開のリポジトリの ops/exam/rounds.py が毎日よぶ（.github/workflows/exam-rounds.yml）。SQL Editor から手でよんでもよい
--
-- 受験コードは今までどおり、試験の2日前から exam_issue_codes()（exam_live.sql）が付け、notify.py が送る。
-- 締切（前日）までに払った人にも、次の1時間のうちにコードが届く。
-- 再受験は、前に受けた日から30日あける（Edge Function exam の checkout で確かめる）。

-- 1. 申し込みの締切
alter table public.exam_rounds add column if not exists apply_until timestamptz;

-- 2. 毎週の回のひな形（非公開。分野ごとの問題数と合格点を含む）
create table if not exists public.exam_weekly (
  cert text primary key check (cert in ('marketer', 'analysis')),
  enabled boolean not null default true,
  title_base text not null,                     -- 例 衛星データビジネス活用検定〔仮〕
  prefix text not null,                         -- 受験番号の頭の1文字（例 M → M261220-00012）
  weekday integer not null check (weekday between 0 and 6),   -- 0＝日曜 … 6＝土曜（日本時間）
  start_time time not null,                     -- 開始の時刻（日本時間）
  start_grace integer not null default 15,      -- 開始の時刻から何分のあいだに始めればよいか
  minutes integer not null,                     -- 試験時間（分）
  n_items integer not null,                     -- 問題数（公開する）
  fee integer not null,                         -- 受験料（税込・円）
  close_hours integer not null default 24,      -- 開始の何時間前に申し込みを締め切るか
  blueprint jsonb not null,                     -- 分野ごとの問題数（exam_round_plans に写す）
  pass_score integer not null,                  -- 合格点（判定のときに見直せる）
  updated_at timestamptz not null default now()
);
alter table public.exam_weekly enable row level security;
revoke all on public.exam_weekly from anon, authenticated;
grant all on public.exam_weekly to service_role;

-- ひな形の行は、このファイルには書かない（分野ごとの問題数と合格点は社外秘）。
-- 非公開のリポジトリの ops/exam/weekly.json を、ops/exam/rounds.py が毎日 exam_weekly に入れてから exam_open_weekly() を呼ぶ。
-- 公開してよい値（ビジネス活用）：毎週日曜 20:00 開始（20:15 までに始める）、60問・90分、受験料1,000円、締切は前日の20:00

-- 3. これからの回を作り、締切を過ぎた回を閉じる
create or replace function public.exam_open_weekly(p_weeks integer default 4)
returns integer
language plpgsql security definer set search_path = '' as $$
declare w record; d date; st timestamptz; rid text; made integer := 0; i integer;
  wd text[] := array['日', '月', '火', '水', '木', '金', '土'];
begin
  update public.exam_rounds set status = 'closed'
   where status = 'open' and apply_until is not null and now() > apply_until;
  for w in select * from public.exam_weekly where enabled loop
    -- 今日（日本時間）から見て次の w.weekday の日
    d := (now() at time zone 'Asia/Tokyo')::date;
    d := d + ((w.weekday - extract(dow from d)::integer + 7) % 7);
    for i in 0 .. greatest(p_weeks, 1) loop
      st := ((d + i * 7) + w.start_time) at time zone 'Asia/Tokyo';
      continue when now() > st - make_interval(hours => w.close_hours);   -- 締切を過ぎた日は作らない
      exit when st > now() + make_interval(days => 7 * greatest(p_weeks, 1));
      rid := w.cert || '-w' || to_char(d + i * 7, 'YYYYMMDD');
      insert into public.exam_rounds (id, cert, title, fee, prefix, window_text, status, starts_at, ends_at, minutes, n_items, apply_until)
      values (rid, w.cert,
              w.title_base || ' ' || to_char(d + i * 7, 'FMMM"月"FMDD"日"') || '（' || wd[extract(dow from d + i * 7)::integer + 1] || '）の回',
              w.fee, w.prefix || to_char(d + i * 7, 'YYMMDD'),
              to_char(d + i * 7, 'YYYY"年"FMMM"月"FMDD"日"') || '（' || wd[extract(dow from d + i * 7)::integer + 1] || '） '
                || to_char(w.start_time, 'FMHH24:MI') || ' 開始（' || to_char(w.start_time + make_interval(mins => w.start_grace), 'FMHH24:MI')
                || ' までに始めてください。試験時間 ' || w.minutes || '分）',
              'open', st, st + make_interval(mins => w.start_grace), w.minutes, w.n_items, st - make_interval(hours => w.close_hours))
      on conflict (id) do nothing;
      if found then
        made := made + 1;
        insert into public.exam_round_plans (round_id, blueprint, pass_score) values (rid, w.blueprint, w.pass_score)
        on conflict (round_id) do nothing;
      end if;
    end loop;
  end loop;
  return made;
end $$;
revoke all on function public.exam_open_weekly(integer) from public, anon, authenticated;
grant execute on function public.exam_open_weekly(integer) to service_role;

-- 4. 前の「第1回（2027年夏の予定・5,300円）」は、支払った人がいなければ受付を閉じる（毎週の回に切り替える）
update public.exam_rounds r set status = 'closed'
 where r.id = 'marketer-2027s' and r.status = 'open'
   and not exists (select 1 from public.exam_entries e where e.round_id = r.id and e.status <> 'pending');

-- 5. 最初の回は、ops/exam/rounds.py が作る（GitHub の Actions の exam-rounds を手で動かしてもよい）
