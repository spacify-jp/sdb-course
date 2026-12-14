-- お問い合わせの窓口（購入後のご質問・ご不満を含む。2026-12-12）。Supabase の SQL Editor で実行する。何度実行してもよい。
-- advisor.sql のあとに実行する（確認する人は advisor_staff と同じ。is_advisor_staff() を使う）。
--
-- 流れ：サイトの「お問い合わせ」（contact/）がこの表に書き込む（読めない）
--   → 非公開のリポジトリの ops/support/sync.py（1時間ごと）が書き出し、受け付けのメールを送る
--   → Claude の定期実行が、種類で分けて回答か下書きを作る
--      ・自動で返す（使い方、講座の内容、誤りの受け付けなど）：点検を通ったものだけ、AI の回答と明記して送る
--      ・佐藤さん確認（解約・返金・支払い・ログインできない・苦情・情報の削除・法人など、お金とアカウントに関わるもの）：
--        下書きを support_drafts に入れ、確認の画面（support/desk/）で佐藤さんが直して「送る」を押したときだけ送る
-- メールアドレスは非公開のリポジトリにも置かない（この表にだけある）。
create table if not exists public.support_tickets (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  name text check (char_length(name) <= 100),
  org text check (char_length(org) <= 150),
  kind text not null default 'other' check (kind in ('howto','content','error','login','cancel','billing','paperwork',
                                                      'complaint','privacy','business','cert','media','partner','other')),
  body text not null check (char_length(body) between 5 and 4000),
  page text check (char_length(page) <= 300),        -- どのページから送ったか
  status text not null default 'new',                -- new / exported / drafted / approved / sent / auto_sent / closed
  route text,                                        -- auto（自動で返す）/ review（佐藤さん確認）。sync.py が決める
  reason text,                                       -- review にした理由（例：解約・返金に関わる）
  token uuid not null default gen_random_uuid(),     -- 評価のリンク用（メールにだけ載せる）
  reply text,                                        -- 送った回答（確認の画面で送ったときに入る）
  acked_at timestamptz,                              -- 受け付けのメールを送った時刻
  answered_at timestamptz,                           -- 回答を送った時刻
  helpful boolean,
  rated_at timestamptz
);
-- 2026-12-14：紹介パートナーへの応募（partner）を足した。前からある表は、ここで決まりを付け直す
alter table public.support_tickets drop constraint if exists support_tickets_kind_check;
alter table public.support_tickets add constraint support_tickets_kind_check check (kind in ('howto','content','error','login','cancel','billing','paperwork',
  'complaint','privacy','business','cert','media','partner','other'));
create index if not exists support_tickets_status_idx on public.support_tickets (status);
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from anon, authenticated;
grant insert (email, name, org, kind, body, page) on public.support_tickets to anon, authenticated;
grant all on public.support_tickets to service_role;
drop policy if exists "問い合わせを送る" on public.support_tickets;
create policy "問い合わせを送る" on public.support_tickets for insert to anon, authenticated with check (status = 'new');

-- Claude の下書き（確認する人だけが読む）
create table if not exists public.support_drafts (
  ticket_id bigint primary key references public.support_tickets(id) on delete cascade,
  body text not null default '',       -- 顧客に送る文の下書き
  notes text not null default '',      -- 確かめてほしい点、根拠、佐藤さんがする操作（Stripe で返金する、など）
  facts text not null default '',      -- 契約の事実（sync.py が表から引いたもの。会員か、プラン、期限、解約予約など）
  edited text,                         -- 確認する人が途中まで直した文
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.support_drafts enable row level security;
revoke all on public.support_drafts from anon, authenticated;
grant select on public.support_drafts to authenticated;
grant all on public.support_drafts to service_role;
drop policy if exists "確認する人が読む" on public.support_drafts;
create policy "確認する人が読む" on public.support_drafts for select to authenticated using ((select public.is_advisor_staff()));

-- 確認の画面の一覧（確認する人でなければ何も返さない）
create or replace function public.support_queue()
returns table (id bigint, created_at timestamptz, email text, name text, org text, kind text, body text, page text,
               status text, route text, reason text, reply text, answered_at timestamptz,
               draft text, notes text, facts text, edited text, drafted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.created_at, t.email, t.name, t.org, t.kind, t.body, t.page, t.status, t.route, t.reason, t.reply, t.answered_at,
         d.body, d.notes, d.facts, d.edited, d.created_at
    from public.support_tickets t
    left join public.support_drafts d on d.ticket_id = t.id
   where public.is_advisor_staff()
     and (t.status not in ('sent', 'auto_sent', 'closed') or coalesce(t.answered_at, t.created_at) > now() - interval '30 days')
   order by t.id desc
   limit 300;
$$;
revoke execute on function public.support_queue() from public, anon;
grant execute on function public.support_queue() to authenticated;

-- 直している途中の文を残す
create or replace function public.support_save(p_id bigint, p_text text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'staff_only'; end if;
  insert into public.support_drafts (ticket_id, edited) values (p_id, p_text)
    on conflict (ticket_id) do update set edited = excluded.edited, updated_at = now();
  return true;
end $$;
revoke execute on function public.support_save(bigint, text) from public, anon;
grant execute on function public.support_save(bigint, text) to authenticated;

-- 送る（status を approved にするだけ。メールは ops/support/sync.py が1時間以内に送り、sent にする）
create or replace function public.support_send(p_id bigint, p_body text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'staff_only'; end if;
  if char_length(trim(coalesce(p_body, ''))) < 1 then raise exception 'empty'; end if;
  update public.support_tickets set status = 'approved', reply = trim(p_body)
   where id = p_id and status not in ('sent', 'auto_sent', 'closed');
  if not found then raise exception 'not_found'; end if;
  insert into public.support_drafts (ticket_id, edited) values (p_id, trim(p_body))
    on conflict (ticket_id) do update set edited = excluded.edited, updated_at = now();
  return true;
end $$;
revoke execute on function public.support_send(bigint, text) from public, anon;
grant execute on function public.support_send(bigint, text) to authenticated;

-- 送らずに閉じる（電話やほかのメールで済んだ、迷惑な送信など）
create or replace function public.support_close(p_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_advisor_staff() then raise exception 'staff_only'; end if;
  update public.support_tickets set status = 'closed', answered_at = now()
   where id = p_id and status not in ('sent', 'auto_sent', 'approved');
  return found;
end $$;
revoke execute on function public.support_close(bigint) from public, anon;
grant execute on function public.support_close(bigint) to authenticated;

-- 自動の回答の評価（メールのリンクから。id と token が合うときだけ、1回だけ）
create or replace function public.rate_support(tid bigint, ttoken uuid, ok boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.support_tickets set helpful = ok, rated_at = now()
   where id = tid and token = ttoken and status in ('auto_sent', 'sent') and rated_at is null;
  return found;
end $$;
revoke all on function public.rate_support(bigint, uuid, boolean) from public;
grant execute on function public.rate_support(bigint, uuid, boolean) to anon, authenticated;
