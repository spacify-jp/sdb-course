-- 独自資格の本試験を、サイトの試験画面で受ける（2026-12-12。監視は自前の録画型）
-- Supabase の SQL Editor で実行する。何度実行してもよい。exams.sql のあとに実行する。
--
-- ・exam_items：問題（正解つき）。だれも読めない（service_role だけ）。非公開のリポジトリの ops/exam/ が試験の前に入れる
-- ・exam_round_plans：回ごとの出題の組み方（分野ごとの問題数＝配点。非公開）と、受験期間・時間
-- ・exam_sittings：受験の記録（だれに、どの問題を、どの順で出し、どう答えたか、画面の記録）。本人は自分の行を読めるが、正解と点数の列は関数でしか返さない
--
-- ブラウザに渡す問題の形：{id, subject, q, choices:[{t}]}（正解・解説は渡さない。選択肢の順は受験者ごとに入れ替える）
-- 答えは「表示した選択肢の番号（0〜3）」で exam_answer() に1問ずつ送る。採点は exam_finish() でサーバーが行う
-- 模擬試験の画面（learn/engine.js の #exam）と同じ部品で表示できる形にそろえている

-- 1. 回の追加の情報（受験期間・時間。だれでも読める exam_rounds に置いてよいもの）
alter table public.exam_rounds add column if not exists starts_at timestamptz;   -- 受験期間の初め（この時刻から受けられる）
alter table public.exam_rounds add column if not exists ends_at timestamptz;     -- 受験期間の終わり（この時刻までに始める）
alter table public.exam_rounds add column if not exists minutes integer;         -- 試験時間（分）
alter table public.exam_rounds add column if not exists n_items integer;         -- 問題数（公開する）

-- 2. 問題（非公開）
create table if not exists public.exam_items (
  id text primary key,                          -- 例 M-P3-0123（ops/exam の台帳と同じ番号）
  cert text not null check (cert in ('marketer', 'analysis')),
  subject text not null,                        -- 大分類（例 1〜5）
  q text not null,
  choices jsonb not null,                       -- [{t, ok}]。ok が true のものが1つだけ
  status text not null default 'live' check (status in ('live', 'review', 'retired')),
  updated_at timestamptz not null default now()
);
alter table public.exam_items enable row level security;
revoke all on public.exam_items from anon, authenticated;
grant all on public.exam_items to service_role;

-- 3. 回ごとの出題の組み方（非公開。分野ごとの問題数は受験者に見せない）
create table if not exists public.exam_round_plans (
  round_id text primary key references public.exam_rounds (id),
  blueprint jsonb not null,                     -- 例 {"1": 11, "2": 16, "3": 16, "4": 13, "5": 24}
  pass_score integer not null,                  -- 合格点（例 56）。判定のときに見直せる
  updated_at timestamptz not null default now()
);
alter table public.exam_round_plans enable row level security;
revoke all on public.exam_round_plans from anon, authenticated;
grant all on public.exam_round_plans to service_role;

-- 4. 受験の記録
create table if not exists public.exam_sittings (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null unique references public.exam_entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  round_id text not null references public.exam_rounds (id),
  items jsonb not null,                         -- [{id, order:[元の選択肢の番号を表示の順に]}]。本人には関数を通して問題文だけ返す
  answers jsonb not null default '{}'::jsonb,   -- {問題の id: 表示した選択肢の番号}
  events jsonb not null default '{}'::jsonb,    -- 画面の記録の回数 {blur, fullscreen_exit, copy, no_face …}
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  finished_at timestamptz,
  score integer,                                -- 採点の結果（本人には返さない）
  by_subject jsonb,                             -- {大分類: [正解の数, 問題の数]}（本人には返さない）
  photo_path text,                              -- 本人確認の写真（Storage の exam-proctor の中。90日で消す）
  created_at timestamptz not null default now()
);
alter table public.exam_sittings enable row level security;
revoke all on public.exam_sittings from anon, authenticated;
grant all on public.exam_sittings to service_role;

-- 受験を始める（または続きから）。支払い済みの本人の申し込みで、受験期間の中だけ。戻り値は受験の id と終わりの時刻
create or replace function public.exam_start(p_entry uuid)
returns table (sitting uuid, ends_at timestamptz, minutes integer, n_items integer)
language plpgsql security definer set search_path = '' as $$
declare e record; r record; pl record; s record; picked jsonb := '[]'::jsonb; k text; n integer; it record;
begin
  select * into e from public.exam_entries where id = p_entry and user_id = (select auth.uid());
  if e is null then raise exception 'entry'; end if;
  select * into s from public.exam_sittings x where x.entry_id = e.id;
  if s is not null then
    if s.finished_at is not null then raise exception 'finished'; end if;
    return query select s.id, s.ends_at, (select r2.minutes from public.exam_rounds r2 where r2.id = s.round_id), jsonb_array_length(s.items);
    return;
  end if;
  if e.status <> 'paid' then raise exception 'status'; end if;
  select * into r from public.exam_rounds where id = e.round_id;
  if r.starts_at is null or now() < r.starts_at or now() > r.ends_at or r.minutes is null then raise exception 'window'; end if;
  select * into pl from public.exam_round_plans where round_id = r.id;
  if pl is null then raise exception 'plan'; end if;
  for k, n in select key, value::integer from jsonb_each_text(pl.blueprint) loop
    for it in select i.id, jsonb_array_length(i.choices) as nc from public.exam_items i
              where i.cert = r.cert and i.subject = k and i.status = 'live' order by random() limit n loop
      picked := picked || jsonb_build_array(jsonb_build_object('id', it.id,
        'order', (select jsonb_agg(g order by random()) from generate_series(0, it.nc - 1) g)));
    end loop;
  end loop;
  -- 分野の順に固まらないよう、問題の順も混ぜる
  picked := (select jsonb_agg(x order by random()) from jsonb_array_elements(picked) x);
  insert into public.exam_sittings (entry_id, user_id, round_id, items, ends_at)
    values (e.id, e.user_id, r.id, picked, now() + make_interval(mins => r.minutes))
    returning * into s;
  return query select s.id, s.ends_at, r.minutes, jsonb_array_length(s.items);
end $$;

-- 問題を出す（正解なし、選択肢は表示の順）。今までの答えも返す（接続が切れたあとの続きのため）
create or replace function public.exam_questions(p_sitting uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s record; out jsonb;
begin
  select * into s from public.exam_sittings where id = p_sitting and user_id = (select auth.uid());
  if s is null then raise exception 'sitting'; end if;
  if s.finished_at is not null then raise exception 'finished'; end if;
  select jsonb_agg(jsonb_build_object('id', i.id, 'subject', i.subject, 'q', i.q,
           'choices', (select jsonb_agg(jsonb_build_object('t', i.choices -> (o.v)::int ->> 't') order by o.n)
                       from jsonb_array_elements_text(x.v -> 'order') with ordinality o(v, n)))
         order by x.n)
    into out
    from jsonb_array_elements(s.items) with ordinality x(v, n)
    join public.exam_items i on i.id = x.v ->> 'id';
  return jsonb_build_object('items', out, 'answers', s.answers, 'ends_at', s.ends_at);
end $$;

-- 1問の答えを保存する（時間内だけ）。idx は表示した選択肢の番号、null で取り消し
create or replace function public.exam_answer(p_sitting uuid, p_item text, p_idx integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  select * into s from public.exam_sittings where id = p_sitting and user_id = (select auth.uid()) for update;
  if s is null or s.finished_at is not null or now() > s.ends_at + interval '30 seconds' then return false; end if;
  if not exists (select 1 from jsonb_array_elements(s.items) x where x ->> 'id' = p_item) then return false; end if;
  if p_idx is null then
    update public.exam_sittings set answers = answers - p_item where id = s.id;
  elsif p_idx between 0 and 9 then
    update public.exam_sittings set answers = answers || jsonb_build_object(p_item, p_idx) where id = s.id;
  else return false; end if;
  return true;
end $$;

-- 画面の記録（タブの切り替え、全画面の解除、コピー、顔が映っていない など）の回数を足す
create or replace function public.exam_event(p_sitting uuid, p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_kind !~ '^[a-z_]{2,20}$' then return; end if;
  update public.exam_sittings
     set events = events || jsonb_build_object(p_kind, coalesce((events ->> p_kind)::int, 0) + 1)
   where id = p_sitting and user_id = (select auth.uid()) and finished_at is null;
end $$;

-- 採点（サーバーだけが正解を見る）。本人の終了と、時間切れのあとの運営の一括処理の両方で使う
create or replace function public.exam_grade(p_sitting uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s record; total integer := 0; subj jsonb := '{}'::jsonb; x jsonb; i record; shown integer; orig integer; ok boolean; cur jsonb;
begin
  select * into s from public.exam_sittings where id = p_sitting;
  for x in select * from jsonb_array_elements(s.items) loop
    select * into i from public.exam_items where id = x ->> 'id';
    shown := (s.answers ->> (x ->> 'id'))::int;
    ok := false;
    if shown is not null then
      orig := (x -> 'order' ->> shown)::int;
      ok := coalesce((i.choices -> orig ->> 'ok')::boolean, false);
    end if;
    if ok then total := total + 1; end if;
    cur := coalesce(subj -> i.subject, '[0,0]'::jsonb);
    subj := subj || jsonb_build_object(i.subject, jsonb_build_array((cur ->> 0)::int + (case when ok then 1 else 0 end), (cur ->> 1)::int + 1));
  end loop;
  update public.exam_sittings set score = total, by_subject = subj, finished_at = coalesce(finished_at, least(now(), ends_at)) where id = s.id;
  update public.exam_entries set status = 'taken', updated_at = now() where id = s.entry_id and status = 'paid';
end $$;
revoke all on function public.exam_grade(uuid) from public, anon, authenticated;

-- 本人が「提出する」を押したとき（時間切れの画面からも呼ぶ）。点数は返さない
create or replace function public.exam_finish(p_sitting uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.exam_sittings where id = p_sitting and user_id = (select auth.uid()) and finished_at is null) then return false; end if;
  perform public.exam_grade(p_sitting);
  return true;
end $$;

-- 時間が切れたまま提出されなかった受験を採点する（ops/exam から1時間おきに呼ぶ）
create or replace function public.exam_grade_expired()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select id from public.exam_sittings where finished_at is null and now() > ends_at + interval '5 minutes' loop
    perform public.exam_grade(r.id); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.exam_grade_expired() from public, anon, authenticated;
grant execute on function public.exam_grade_expired() to service_role;

-- 本人が自分の受験の状態を見る（点数は出さない）
create or replace function public.exam_my_sitting(p_entry uuid)
returns table (sitting uuid, started_at timestamptz, ends_at timestamptz, finished_at timestamptz, photo boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.started_at, s.ends_at, s.finished_at, s.photo_path is not null
  from public.exam_sittings s where s.entry_id = p_entry and s.user_id = (select auth.uid());
$$;

revoke all on function public.exam_start(uuid), public.exam_questions(uuid), public.exam_answer(uuid, text, integer),
  public.exam_event(uuid, text), public.exam_finish(uuid), public.exam_my_sitting(uuid) from public, anon;
grant execute on function public.exam_start(uuid), public.exam_questions(uuid), public.exam_answer(uuid, text, integer),
  public.exam_event(uuid, text), public.exam_finish(uuid), public.exam_my_sitting(uuid) to authenticated;

-- 5. 本人確認の写真とカメラの静止画（Storage）。本人は自分のフォルダに置くだけ（読めない・消せない）。運営は service_role で読む
insert into storage.buckets (id, name, public) values ('exam-proctor', 'exam-proctor', false) on conflict (id) do nothing;
drop policy if exists "exam proctor: own upload" on storage.objects;
create policy "exam proctor: own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'exam-proctor' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 本人確認の写真を置いたことを記録する（パスは本人のフォルダの中だけ）
create or replace function public.exam_photo(p_sitting uuid, p_path text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if split_part(p_path, '/', 1) <> (select auth.uid())::text or split_part(p_path, '/', 2) <> p_sitting::text then return false; end if;
  update public.exam_sittings set photo_path = p_path where id = p_sitting and user_id = (select auth.uid()) and finished_at is null;
  return found;
end $$;
revoke all on function public.exam_photo(uuid, text) from public, anon;
grant execute on function public.exam_photo(uuid, text) to authenticated;

-- 6. 合否の判定（exam/desk/。advisor_staff だけ。advisor.sql の is_advisor_staff() を使う）
alter table public.exam_entries add column if not exists decided_at timestamptz;          -- 合否を確定した時刻
alter table public.exam_entries add column if not exists result_notified_at timestamptz;  -- 結果のメールを送った時刻（ops/exam/notify.py）
alter table public.exam_round_plans add column if not exists void_items text[] not null default '{}';  -- 全員正解にした問題

-- 運営が本人確認の写真とカメラの静止画を見る
drop policy if exists "exam proctor: staff reads" on storage.objects;
create policy "exam proctor: staff reads" on storage.objects for select to authenticated
  using (bucket_id = 'exam-proctor' and public.is_advisor_staff());

-- 受験した人の一覧（名前・受験番号・点数・分野ごと・画面の記録・写真の有無）。全員正解にした問題を足した点で返す
create or replace function public.exam_desk(p_round text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare pl record; out jsonb;
begin
  if not public.is_advisor_staff() then raise exception 'staff'; end if;
  select * into pl from public.exam_round_plans where round_id = p_round;
  select jsonb_agg(jsonb_build_object(
      'entry', e.id, 'exam_no', e.exam_no, 'name', e.name, 'status', e.status, 'decided', e.decided_at is not null,
      'sitting', s.id, 'started_at', s.started_at, 'finished_at', s.finished_at,
      'minutes_used', round(extract(epoch from (coalesce(s.finished_at, s.ends_at) - s.started_at)) / 60),
      'score', s.score + coalesce((select count(*) from jsonb_array_elements(s.items) x
                 where x ->> 'id' = any(coalesce(pl.void_items, '{}')) and not public.exam_item_ok(s.id, x ->> 'id')), 0),
      'by_subject', s.by_subject, 'events', s.events, 'photo_path', s.photo_path, 'user_id', s.user_id)
    order by e.seq)
    into out
    from public.exam_entries e left join public.exam_sittings s on s.entry_id = e.id
   where e.round_id = p_round and e.status in ('paid', 'taken', 'passed', 'failed');
  return jsonb_build_object('plan', jsonb_build_object('pass_score', pl.pass_score, 'void_items', pl.void_items, 'n', (select sum(value::int) from jsonb_each_text(pl.blueprint))),
                            'rows', coalesce(out, '[]'::jsonb));
end $$;

-- ある受験で、ある問題に正しく答えたか
create or replace function public.exam_item_ok(p_sitting uuid, p_item text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((i.choices -> ((x -> 'order' ->> ((s.answers ->> p_item)::int))::int) ->> 'ok')::boolean, false)
  from public.exam_sittings s
  cross join lateral jsonb_array_elements(s.items) x
  join public.exam_items i on i.id = p_item
  where s.id = p_sitting and x ->> 'id' = p_item and s.answers ? p_item;
$$;
revoke all on function public.exam_item_ok(uuid, text) from public, anon, authenticated;

-- 問題ごとの正答率と識別力（上位27%と下位27%の正答率の差）。誤りの疑い（識別力がマイナス）を見つける
create or replace function public.exam_item_stats(p_round text)
returns table (item text, subject text, q text, n integer, p numeric, d numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'staff'; end if;
  return query
  with s as (select x.id, x.score, ntile(100) over (order by x.score) as pct from public.exam_sittings x where x.round_id = p_round and x.finished_at is not null),
       a as (select s.id, s.pct, it ->> 'id' as item, public.exam_item_ok(s.id, it ->> 'id') as ok
               from s join public.exam_sittings x on x.id = s.id cross join lateral jsonb_array_elements(x.items) it)
  select a.item, i.subject, left(i.q, 60), count(*)::int,
         round(avg(case when a.ok then 1 else 0 end), 2),
         round(coalesce(avg(case when a.ok then 1 else 0 end) filter (where a.pct > 73), 0) - coalesce(avg(case when a.ok then 1 else 0 end) filter (where a.pct <= 27), 0), 2)
    from a join public.exam_items i on i.id = a.item
   group by a.item, i.subject, i.q
   order by 6 asc, 5 asc;
end $$;

-- 合否を確定する。合格点と全員正解にする問題を入れ、受験した人を passed / failed にし、合格証を出す。もう一度押すとやり直せる（合格証は取り消さない）
create or replace function public.exam_decide(p_round text, p_pass integer, p_void text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; sc integer; np integer := 0; nf integer := 0; certs integer;
begin
  if not public.is_advisor_staff() then raise exception 'staff'; end if;
  update public.exam_round_plans set pass_score = p_pass, void_items = coalesce(p_void, '{}'), updated_at = now() where round_id = p_round;
  for r in select s.*, e.id as eid from public.exam_sittings s join public.exam_entries e on e.id = s.entry_id
            where s.round_id = p_round and s.finished_at is not null and e.status in ('taken', 'passed', 'failed') loop
    sc := r.score + coalesce((select count(*) from jsonb_array_elements(r.items) x
            where x ->> 'id' = any(coalesce(p_void, '{}')) and not public.exam_item_ok(r.id, x ->> 'id')), 0);
    update public.exam_entries set score = sc, status = case when sc >= p_pass then 'passed' else 'failed' end, decided_at = now(), updated_at = now() where id = r.eid;
    if sc >= p_pass then np := np + 1; else nf := nf + 1; end if;
  end loop;
  certs := public.issue_certificates(p_round);
  return jsonb_build_object('passed', np, 'failed', nf, 'certificates', certs);
end $$;

-- 不正と判断した受験を不合格にする（合格証があれば取り消す）
create or replace function public.exam_disqualify(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'staff'; end if;
  update public.exam_entries set status = 'failed', decided_at = now(), updated_at = now() where id = p_entry;
  update public.certificates set revoked = true where entry_id = p_entry;
end $$;

-- 本人が結果を見る：合否と、分野ごとの理解の目安（A＝80%以上、B＝60%以上、C＝それ未満）。点数と問題ごとの正誤は返さない
create or replace function public.exam_my_result(p_entry uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', e.status,
    'levels', (select jsonb_object_agg(k, case when (v ->> 0)::numeric / greatest((v ->> 1)::numeric, 1) >= 0.8 then 'A'
                                               when (v ->> 0)::numeric / greatest((v ->> 1)::numeric, 1) >= 0.6 then 'B' else 'C' end)
               from jsonb_each(s.by_subject) as t(k, v)))
  from public.exam_entries e join public.exam_sittings s on s.entry_id = e.id
  where e.id = p_entry and e.user_id = (select auth.uid()) and e.decided_at is not null;
$$;

revoke all on function public.exam_desk(text), public.exam_item_stats(text), public.exam_decide(text, integer, text[]), public.exam_disqualify(uuid), public.exam_my_result(uuid) from public, anon;
grant execute on function public.exam_desk(text), public.exam_item_stats(text), public.exam_decide(text, integer, text[]), public.exam_disqualify(uuid), public.exam_my_result(uuid) to authenticated;
