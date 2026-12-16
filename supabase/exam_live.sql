-- 独自資格の本試験を、サイトの試験画面で受ける（2026-12-12。日程を決めた一斉受験・全画面。カメラは使わない）
-- Supabase の SQL Editor で実行する。何度実行してもよい。exams.sql のあとに実行する。
--
-- ・exam_items：問題（正解つき）。だれも読めない（service_role だけ）。非公開のリポジトリの ops/exam/ が試験の前に入れる
-- ・exam_round_plans：回ごとの出題の組み方（分野ごとの問題数＝配点。非公開）と、受験期間・時間
-- ・exam_sittings：受験の記録（だれに、どの問題を、どの順で出し、どう答えたか、画面の記録）。本人は自分の行を読めるが、正解と点数の列は関数でしか返さない
--
-- ブラウザに渡す問題の形：{id, subject, q, choices:[{t}]}（正解・解説は渡さない。選択肢の順は受験者ごとに入れ替える）
-- 答えは「表示した選択肢の番号（0〜3）」で exam_answer() に1問ずつ送る。採点は exam_finish() でサーバーが行う
-- 模擬試験の画面（learn/engine.js の #exam）と同じ部品で表示できる形にそろえている
-- 2026-12-13：実務形式（60問・90分）のため、多形式にした。kind＝single（1つ選ぶ）/ multi（すべて選ぶ）/ order（並べ替え）、
--   fig（図の SVG）、stem（事例の本文）、grp（事例の連問。まとめて出し、grp_seq の順）、family（数字を変えた計算の仲間。1回の受験に1つだけ）。
--   multi と order の答えは exam_answer_list() に「表示した選択肢の番号の並び」で送る。正誤は exam_ans_ok() の1か所で決める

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
-- 多形式（2026-12-13）。choices は single/multi が [{t, ok}]（multi は ok が1つ以上）、order が [{t, pos}]（pos は正しい順の 0 から）
alter table public.exam_items add column if not exists kind text not null default 'single';
alter table public.exam_items add column if not exists style text;          -- 形式の名前（basic/figure/case/calc/order/match/error/multi/scene。集計用）
alter table public.exam_items add column if not exists fig text;            -- 図（SVG の文字列）。画面は img の data URL で出す
alter table public.exam_items add column if not exists stem text;           -- 事例の本文（連問の各問に同じものを入れる）
alter table public.exam_items add column if not exists grp text;            -- 事例の連問の束。同じ grp は同じ回にまとめて出す
alter table public.exam_items add column if not exists grp_seq integer;     -- 束の中の順
alter table public.exam_items add column if not exists family text;         -- 数字を変えた計算の仲間。1回の受験に1つだけ
alter table public.exam_items drop constraint if exists exam_items_kind_check;
alter table public.exam_items add constraint exam_items_kind_check check (kind in ('single', 'multi', 'order'));
-- try＝試しの問題（採点しない。答えのデータを集めてから live にする）
alter table public.exam_items drop constraint if exists exam_items_status_check;
alter table public.exam_items add constraint exam_items_status_check check (status in ('live', 'try', 'review', 'retired'));
-- 自動の見直し（exam_ondemand.sql の exam_auto_items）が外した時刻。非公開のリポジトリの items.py は、これが入った問題を live に戻さない
alter table public.exam_items add column if not exists auto_review_at timestamptz;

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
alter table public.exam_round_plans add column if not exists n_try integer not null default 0;  -- まぜる試しの問題の数（採点しない。0 なら出さない）

-- 4. 受験の記録
create table if not exists public.exam_sittings (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null unique references public.exam_entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  round_id text not null references public.exam_rounds (id),
  items jsonb not null,                         -- [{id, order:[元の選択肢の番号を表示の順に]}]。本人には関数を通して問題文だけ返す
  answers jsonb not null default '{}'::jsonb,   -- {問題の id: 表示した選択肢の番号}
  events jsonb not null default '{}'::jsonb,    -- 操作の記録の回数 {blur, fullscreen_exit, copy}
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  finished_at timestamptz,
  score integer,                                -- 採点の結果（本人には返さない）
  by_subject jsonb,                             -- {大分類: [正解の数, 問題の数]}（本人には返さない）
  created_at timestamptz not null default now()
);
alter table public.exam_sittings add column if not exists event_log jsonb not null default '[]'::jsonb;  -- 操作の記録の時刻 [{k, t}]（300件まで）
alter table public.exam_sittings enable row level security;
revoke all on public.exam_sittings from anon, authenticated;
grant all on public.exam_sittings to service_role;

-- 受験コード（1人ずつ・1回ずつ。2026-12-12 佐藤さんの決定）。試験の2日前に非公開のリポジトリの ops/exam/notify.py がメールで送る。
-- 試験専用ページ exam/room/ は、このコードを入れるだけで入れる（ログインは要らない。スマホでも受けられる）
alter table public.exam_entries add column if not exists access_code text unique;   -- 例 ABCD2345EFGH（表示は ABCD-2345-EFGH）
alter table public.exam_entries add column if not exists code_sent_at timestamptz;   -- コードのメールを送った時刻
alter table public.exam_sittings add column if not exists answer_at jsonb not null default '{}'::jsonb;  -- 問題ごとに最後に答えた時刻（答える速さの確認）

-- 前の「ログインした本人が受ける」関数を外す（受験コードの関数に置き換えた）
drop function if exists public.exam_start(uuid);
drop function if exists public.exam_questions(uuid);
drop function if exists public.exam_answer(uuid, text, integer);
drop function if exists public.exam_event(uuid, text);
drop function if exists public.exam_finish(uuid);
drop function if exists public.exam_my_sitting(uuid);

-- コードを作る（紛らわしい 0/O・1/I を除いた32文字から12文字。約60ビット）
create or replace function public.exam_new_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '' order by i)
  from (select uuid_send(gen_random_uuid()) as b) x, unnest(array[0,1,2,3,4,5,10,11,12,13,14,15]) i;
$$;
revoke all on function public.exam_new_code() from public, anon, authenticated;

-- コードから申し込みを引く（ハイフン・空白・小文字は気にしない）
create or replace function public.exam_code_entry(p_code text) returns uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.exam_entries e
   where e.access_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
     and e.access_code is not null and e.status in ('paid', 'taken', 'passed', 'failed');
$$;
revoke all on function public.exam_code_entry(text) from public, anon, authenticated;

-- 入口：コードが正しければ、回の案内と受験の状態を返す（名前は返さない。受験番号だけ）
create or replace function public.exam_room(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e record; r record; s record; st text;
begin
  select * into e from public.exam_entries where id = public.exam_code_entry(p_code);
  if e.id is null then raise exception 'code'; end if;
  select * into r from public.exam_rounds where id = e.round_id;
  select * into s from public.exam_sittings where entry_id = e.id;
  st := case when s.finished_at is not null or e.status <> 'paid' and s.id is null then 'finished'
             when s.id is not null then 'started'
             when r.starts_at is null or now() < r.starts_at then 'before'
             when now() > r.ends_at then 'after' else 'ready' end;
  return jsonb_build_object('exam_no', e.exam_no, 'title', r.title, 'starts_at', r.starts_at, 'ends_at', r.ends_at,
    'minutes', r.minutes, 'n_items', r.n_items, 'state', st, 'sitting_ends_at', s.ends_at,
    'n_try', coalesce((select pl.n_try from public.exam_round_plans pl where pl.round_id = r.id), 0));
end $$;

-- 受験を始める（または続きから）。受験期間（starts_at〜ends_at に始める）の中だけ。戻り値は終わりの時刻
create or replace function public.exam_start(p_code text)
returns table (ends_at timestamptz, minutes integer, n_items integer)
language plpgsql security definer set search_path = '' as $$
declare e record; r record; pl record; s record; picked jsonb := '[]'::jsonb; units jsonb := '[]'::jsonb; unit jsonb;
        k text; n integer; left_n integer; sz integer; u record; it record;
begin
  select * into e from public.exam_entries where id = public.exam_code_entry(p_code) for update;
  if e.id is null then raise exception 'code'; end if;
  select * into s from public.exam_sittings x where x.entry_id = e.id;
  if s.id is not null then
    if s.finished_at is not null then raise exception 'finished'; end if;
    return query select s.ends_at, (select r2.minutes from public.exam_rounds r2 where r2.id = s.round_id), jsonb_array_length(s.items);
    return;
  end if;
  if e.status <> 'paid' then raise exception 'status'; end if;
  select * into r from public.exam_rounds where id = e.round_id;
  if r.starts_at is null or now() < r.starts_at or now() > r.ends_at or r.minutes is null then raise exception 'window'; end if;
  select * into pl from public.exam_round_plans where round_id = r.id;
  if pl.round_id is null then raise exception 'plan'; end if;
  -- 分野ごとに「出す単位」を混ぜて選ぶ。単位＝事例の連問の束（まとめて・grp_seq の順）、計算の仲間（1つだけ）、それ以外の1問
  for k, n in select key, value::integer from jsonb_each_text(pl.blueprint) loop
    left_n := n;
    for u in select coalesce('g:' || i.grp, 'f:' || i.family, 'i:' || i.id) as ukey, count(*)::int as nu, bool_or(i.grp is not null) as is_grp
               from public.exam_items i where i.cert = r.cert and i.subject = k and i.status = 'live'
              group by 1 order by random() loop
      exit when left_n <= 0;
      sz := case when u.is_grp then u.nu else 1 end;
      continue when sz > left_n;
      unit := '[]'::jsonb;
      for it in select i.id, jsonb_array_length(i.choices) as nc from public.exam_items i
                 where i.cert = r.cert and i.subject = k and i.status = 'live' and coalesce('g:' || i.grp, 'f:' || i.family, 'i:' || i.id) = u.ukey
                 order by case when u.is_grp then i.grp_seq end, random() limit sz loop
        unit := unit || jsonb_build_array(jsonb_build_object('id', it.id,
          'order', (select jsonb_agg(g order by random()) from generate_series(0, it.nc - 1) g)));
      end loop;
      units := units || jsonb_build_array(unit);
      left_n := left_n - sz;
    end loop;
  end loop;
  -- 出す問題が足りないときは始めない（問題を入れる前や、自動の見直しで減りすぎたとき）
  if jsonb_array_length(units) = 0 or (select sum(jsonb_array_length(v)) from jsonb_array_elements(units) v)
       < (select sum(value::int) from jsonb_each_text(pl.blueprint)) then raise exception 'items'; end if;
  -- 試しの問題（採点しない）。n_try が 0 なら出さない
  if coalesce(pl.n_try, 0) > 0 then
    for it in select i.id, jsonb_array_length(i.choices) as nc from public.exam_items i
               where i.cert = r.cert and i.status = 'try' and i.grp is null order by random() limit pl.n_try loop
      units := units || jsonb_build_array(jsonb_build_array(jsonb_build_object('id', it.id, 'try', true,
        'order', (select jsonb_agg(g order by random()) from generate_series(0, it.nc - 1) g))));
    end loop;
  end if;
  -- 分野の順に固まらないよう、単位の順を混ぜる（束の中の順は保つ）
  picked := coalesce((select jsonb_agg(q.v order by q.r, q.n)
                        from (select u2.r, x.n, x.v from (select v, random() as r from jsonb_array_elements(units) v) u2
                              cross join lateral jsonb_array_elements(u2.v) with ordinality x(v, n)) q), '[]'::jsonb);
  insert into public.exam_sittings (entry_id, user_id, round_id, items, ends_at)
    values (e.id, e.user_id, r.id, picked, now() + make_interval(mins => r.minutes))
    returning * into s;
  return query select s.ends_at, r.minutes, jsonb_array_length(s.items);
end $$;

-- 受験中の行を引く（時間内・未提出）
create or replace function public.exam_code_sitting(p_code text) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.exam_sittings s where s.entry_id = public.exam_code_entry(p_code) and s.finished_at is null;
$$;
revoke all on function public.exam_code_sitting(text) from public, anon, authenticated;

-- 問題を出す（正解なし、選択肢は表示の順）。今までの答えも返す（接続が切れたあとの続きのため）
create or replace function public.exam_questions(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s record; out jsonb;
begin
  select * into s from public.exam_sittings where id = public.exam_code_sitting(p_code);
  if s.id is null then raise exception 'sitting'; end if;
  select jsonb_agg(jsonb_build_object('id', i.id, 'subject', i.subject, 'q', i.q,
           'kind', i.kind, 'fig', i.fig, 'stem', i.stem, 'grp', i.grp,
           'choices', (select jsonb_agg(jsonb_build_object('t', i.choices -> (o.v)::int ->> 't') order by o.n)
                       from jsonb_array_elements_text(x.v -> 'order') with ordinality o(v, n)))
         order by x.n)
    into out
    from jsonb_array_elements(s.items) with ordinality x(v, n)
    join public.exam_items i on i.id = x.v ->> 'id';
  return jsonb_build_object('items', out, 'answers', s.answers, 'ends_at', s.ends_at);
end $$;

-- 1問の答えを保存する（時間内だけ）。idx は表示した選択肢の番号、null で取り消し。答えた時刻も残す
create or replace function public.exam_answer(p_code text, p_item text, p_idx integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  select * into s from public.exam_sittings where id = public.exam_code_sitting(p_code) for update;
  if s.id is null or now() > s.ends_at + interval '30 seconds' then return false; end if;
  if not exists (select 1 from jsonb_array_elements(s.items) x where x ->> 'id' = p_item) then return false; end if;
  if p_idx is null then
    update public.exam_sittings set answers = answers - p_item, answer_at = answer_at || jsonb_build_object(p_item, now()) where id = s.id;
  elsif p_idx between 0 and 9 then
    update public.exam_sittings set answers = answers || jsonb_build_object(p_item, p_idx), answer_at = answer_at || jsonb_build_object(p_item, now()) where id = s.id;
  else return false; end if;
  return true;
end $$;

-- 複数の答え（multi＝選んだ番号、order＝上から順に並べた番号）を保存する。空か null で取り消し
create or replace function public.exam_answer_list(p_code text, p_item text, p_idx integer[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  select * into s from public.exam_sittings where id = public.exam_code_sitting(p_code) for update;
  if s.id is null or now() > s.ends_at + interval '30 seconds' then return false; end if;
  if not exists (select 1 from jsonb_array_elements(s.items) x where x ->> 'id' = p_item) then return false; end if;
  if p_idx is null or cardinality(p_idx) = 0 then
    update public.exam_sittings set answers = answers - p_item, answer_at = answer_at || jsonb_build_object(p_item, now()) where id = s.id;
  elsif cardinality(p_idx) <= 10 and not exists (select 1 from unnest(p_idx) v where v is null or v not between 0 and 9)
        and (select count(distinct v) from unnest(p_idx) v) = cardinality(p_idx) then
    update public.exam_sittings set answers = answers || jsonb_build_object(p_item, to_jsonb(p_idx)), answer_at = answer_at || jsonb_build_object(p_item, now()) where id = s.id;
  else return false; end if;
  return true;
end $$;

-- 1問の正誤（形式ごと）。kind・選択肢・表示の順・答え から決める。採点と分析はすべてこれを使う
create or replace function public.exam_ans_ok(p_kind text, p_choices jsonb, p_order jsonb, p_ans jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare got integer[]; want integer[]; a record;
begin
  if p_ans is null or jsonb_typeof(p_ans) = 'null' then return false; end if;
  if coalesce(p_kind, 'single') = 'single' then
    if jsonb_typeof(p_ans) <> 'number' then return false; end if;
    return coalesce((p_choices -> ((p_order ->> (p_ans #>> '{}')::int)::int) ->> 'ok')::boolean, false);
  end if;
  if jsonb_typeof(p_ans) <> 'array' then return false; end if;
  if p_kind = 'multi' then
    select array_agg(o order by o) into got from (select (p_order ->> (v #>> '{}')::int)::int as o from jsonb_array_elements(p_ans) v) t;
    select array_agg((c.n - 1)::int order by c.n) into want
      from jsonb_array_elements(p_choices) with ordinality c(v, n) where coalesce((c.v ->> 'ok')::boolean, false);
    return got is not null and got = want;
  elsif p_kind = 'order' then
    if jsonb_array_length(p_ans) <> jsonb_array_length(p_choices) then return false; end if;
    for a in select v, n from jsonb_array_elements(p_ans) with ordinality t(v, n) loop
      if (p_choices -> ((p_order ->> (a.v #>> '{}')::int)::int) ->> 'pos')::int is distinct from (a.n - 1)::int then return false; end if;
    end loop;
    return true;
  end if;
  return false;
end $$;
revoke all on function public.exam_ans_ok(text, jsonb, jsonb, jsonb) from public, anon, authenticated;

-- 操作の記録（ほかのタブやアプリへの切り替え、全画面の解除、コピー）の回数と時刻を足す。受験者には「不正防止のため操作の記録を取る」と伝えている
create or replace function public.exam_event(p_code text, p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_kind !~ '^[a-z_]{2,20}$' then return; end if;
  update public.exam_sittings
     set events = events || jsonb_build_object(p_kind, coalesce((events ->> p_kind)::int, 0) + 1),
         event_log = case when jsonb_array_length(event_log) < 300
                          then event_log || jsonb_build_array(jsonb_build_object('k', p_kind, 't', now())) else event_log end
   where id = public.exam_code_sitting(p_code);
end $$;

-- 採点（サーバーだけが正解を見る）。本人の終了と、時間切れのあとの運営の一括処理の両方で使う
create or replace function public.exam_grade(p_sitting uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s record; total integer := 0; subj jsonb := '{}'::jsonb; x jsonb; i record; ok boolean; cur jsonb;
begin
  select * into s from public.exam_sittings where id = p_sitting;
  for x in select * from jsonb_array_elements(s.items) loop
    continue when coalesce((x ->> 'try')::boolean, false);   -- 試しの問題は採点しない
    select * into i from public.exam_items where id = x ->> 'id';
    ok := public.exam_ans_ok(i.kind, i.choices, x -> 'order', s.answers -> (x ->> 'id'));
    if ok then total := total + 1; end if;
    cur := coalesce(subj -> i.subject, '[0,0]'::jsonb);
    subj := subj || jsonb_build_object(i.subject, jsonb_build_array((cur ->> 0)::int + (case when ok then 1 else 0 end), (cur ->> 1)::int + 1));
  end loop;
  update public.exam_sittings set score = total, by_subject = subj, finished_at = coalesce(finished_at, least(now(), ends_at)) where id = s.id;
  update public.exam_entries set status = 'taken', updated_at = now() where id = s.entry_id and status = 'paid';
end $$;
revoke all on function public.exam_grade(uuid) from public, anon, authenticated;

-- 本人が「提出する」を押したとき（時間切れの画面からも呼ぶ）。点数は返さない
create or replace function public.exam_finish(p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare sid uuid := public.exam_code_sitting(p_code);
begin
  if sid is null then return false; end if;
  perform public.exam_grade(sid);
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

-- 試験の2日前から、支払い済みの人に受験コードを付けて返す（ops/exam/notify.py がメールで送り、code_sent_at を入れる）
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

revoke all on function public.exam_room(text), public.exam_start(text), public.exam_questions(text), public.exam_answer(text, text, integer),
  public.exam_answer_list(text, text, integer[]), public.exam_event(text, text), public.exam_finish(text) from public;
grant execute on function public.exam_room(text), public.exam_start(text), public.exam_questions(text), public.exam_answer(text, text, integer),
  public.exam_answer_list(text, text, integer[]), public.exam_event(text, text), public.exam_finish(text) to anon, authenticated;

-- 5. カメラと本人確認の写真は使わない（2026-12-12 にやめた）。前に作った部品を外す
--    Storage の exam-proctor のバケツは空のまま残る（要らなければ Supabase の画面の Storage から消す）
drop policy if exists "exam proctor: own upload" on storage.objects;
drop policy if exists "exam proctor: staff reads" on storage.objects;
drop function if exists public.exam_photo(uuid, text);
alter table public.exam_sittings drop column if exists photo_path;

-- 6. 合否の判定（exam/desk/。advisor_staff だけ。advisor.sql の is_advisor_staff() を使う）
alter table public.exam_entries add column if not exists decided_at timestamptz;          -- 合否を確定した時刻
alter table public.exam_entries add column if not exists result_notified_at timestamptz;  -- 結果のメールを送った時刻（ops/exam/notify.py）
alter table public.exam_round_plans add column if not exists void_items text[] not null default '{}';  -- 全員正解にした問題

-- 受験した人の一覧（名前・受験番号・点数・分野ごと・操作の記録の回数と時刻）。全員正解にした問題を足した点で返す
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
      'by_subject', s.by_subject, 'events', s.events, 'log', s.event_log, 'answer_at', s.answer_at,
      'code_sent', e.code_sent_at is not null)
    order by e.seq)
    into out
    from public.exam_entries e left join public.exam_sittings s on s.entry_id = e.id
   where e.round_id = p_round and e.status in ('paid', 'taken', 'passed', 'failed');
  return jsonb_build_object('plan', jsonb_build_object('pass_score', pl.pass_score, 'void_items', pl.void_items, 'n', (select sum(value::int) from jsonb_each_text(pl.blueprint))),
                            'rows', coalesce(out, '[]'::jsonb));
end $$;

-- 答えの並びがよく似た2人（相談の疑い）。2人とも同じ問題をまちがえ、同じ選択肢を選んだ数（same_wrong）が多い組を返す
create or replace function public.exam_pairs(p_round text)
returns table (a text, b text, shared integer, both_wrong integer, same_wrong integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'staff'; end if;
  return query
  with w as (
    select s.id as sid, e.exam_no, x ->> 'id' as item,
           (x -> 'order' ->> ((s.answers ->> (x ->> 'id'))::int))::int as orig
      from public.exam_sittings s join public.exam_entries e on e.id = s.entry_id
      cross join lateral jsonb_array_elements(s.items) x
     where s.round_id = p_round and s.finished_at is not null and jsonb_typeof(s.answers -> (x ->> 'id')) = 'number'),
  k as (select w.*, coalesce((i.choices -> w.orig ->> 'ok')::boolean, false) as ok from w join public.exam_items i on i.id = w.item)
  select k1.exam_no, k2.exam_no, count(*)::int,
         (count(*) filter (where not k1.ok and not k2.ok))::int,
         (count(*) filter (where not k1.ok and not k2.ok and k1.orig = k2.orig))::int
    from k k1 join k k2 on k1.item = k2.item and k1.sid < k2.sid
   group by 1, 2
  having count(*) filter (where not k1.ok and not k2.ok and k1.orig = k2.orig) >= 8
     and count(*) filter (where not k1.ok and not k2.ok and k1.orig = k2.orig) >= 0.75 * count(*) filter (where not k1.ok and not k2.ok)
   order by 5 desc limit 50;
end $$;
revoke all on function public.exam_pairs(text) from public, anon;
grant execute on function public.exam_pairs(text) to authenticated;

-- ある受験で、ある問題に正しく答えたか（答えていなければ false。出していない問題は null）
create or replace function public.exam_item_ok(p_sitting uuid, p_item text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.exam_ans_ok(i.kind, i.choices, x -> 'order', s.answers -> p_item)
  from public.exam_sittings s
  cross join lateral jsonb_array_elements(s.items) x
  join public.exam_items i on i.id = p_item
  where s.id = p_sitting and x ->> 'id' = p_item;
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
-- retake_after：この日時より後に始まる回なら申し込める（受け終えた時刻＋30日。Edge Function exam の再受験の決まりと同じ）。
-- 不合格の人を講座の章へ案内するのに使う（画面は assets/cert.js、メールは非公開のリポジトリの ops/exam/notify.py。2026-12-12）
create or replace function public.exam_my_result(p_entry uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', e.status,
    'retake_after', s.finished_at + interval '30 days',
    'levels', (select jsonb_object_agg(k, case when (v ->> 0)::numeric / greatest((v ->> 1)::numeric, 1) >= 0.8 then 'A'
                                               when (v ->> 0)::numeric / greatest((v ->> 1)::numeric, 1) >= 0.6 then 'B' else 'C' end)
               from jsonb_each(s.by_subject) as t(k, v)))
  from public.exam_entries e join public.exam_sittings s on s.entry_id = e.id
  where e.id = p_entry and e.user_id = (select auth.uid()) and e.decided_at is not null;
$$;

revoke all on function public.exam_desk(text), public.exam_item_stats(text), public.exam_decide(text, integer, text[]), public.exam_disqualify(uuid), public.exam_my_result(uuid) from public, anon;
grant execute on function public.exam_desk(text), public.exam_item_stats(text), public.exam_decide(text, integer, text[]), public.exam_disqualify(uuid), public.exam_my_result(uuid) to authenticated;
