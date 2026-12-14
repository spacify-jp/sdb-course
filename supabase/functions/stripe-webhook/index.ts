// Stripe からの知らせ（webhook）を受けて、会員の状態（subscriptions 表）を書き換える。
// この関数は「JWT の確認」を切って載せる（Stripe はログインしていないため）。代わりに署名を確かめる。
// 必要な秘密の値：STRIPE_SECRET_KEY、STRIPE_WEBHOOK_SECRET（SUPABASE_* は自動）
// Supabase の鍵（古い形式の鍵が無いプロジェクトでは、新しい形式の鍵を使う）
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
const enc = new TextEncoder();

async function verify(body: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=", 2)) as [string, string][]);
  const t = parts["t"];
  const sigs = header.split(",").filter((kv) => kv.startsWith("v1=")).map((kv) => kv.slice(3));
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;          // 5分より古い知らせは受けない
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(t + "." + body)));
  const hex = Array.from(mac).map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === hex.length && [...s].reduce((a, c, i) => a | (c.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}

async function stripeGet(path: string) {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    headers: { Authorization: "Bearer " + Deno.env.get("STRIPE_SECRET_KEY"), "Stripe-Version": "2024-06-20" },
  });
  const d = await r.json();
  if (!r.ok) throw new Error("Stripe: " + (d.error?.message || r.status));
  return d;
}

async function save(row: Record<string, unknown>) {
  const SB = Deno.env.get("SUPABASE_URL")!, SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  const r = await fetch(SB + "/rest/v1/subscriptions?on_conflict=user_id,course", {
    method: "POST",
    headers: { apikey: SR, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error("保存できませんでした: " + r.status + " " + (await r.text()));
}

const COURSES = ["sdb", "marketer", "analysis", "advisor", "report"];   // advisor は有料顧問チャット、report は業界別レポート 個人版

// 友だちの紹介：紹介した人の Stripe の残高に560円分を足す（次の請求から引かれる）
const REF_CREDIT = 560;
async function sb(path: string, init: RequestInit = {}) {
  const SB = Deno.env.get("SUPABASE_URL")!, SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  const r = await fetch(SB + "/rest/v1/" + path, { ...init, headers: { apikey: SR, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error("Supabase: " + r.status + " " + (await r.text()));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function stripePost(path: string, params: URLSearchParams, idem: string) {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + Deno.env.get("STRIPE_SECRET_KEY"), "Stripe-Version": "2024-06-20",
      "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": idem },
    body: params,
  });
  const d = await r.json();
  if (!r.ok) throw new Error("Stripe: " + (d.error?.message || r.status));
  return d;
}
// まだ足していない紹介の特典を、紹介した人が Stripe の顧客になっていれば足す
async function payReferrer(referrer: string) {
  const rows = await sb("referrals?select=id&credited=eq.false&referrer=eq." + referrer);
  if (!rows?.length) return;
  const subs = await sb("subscriptions?select=stripe_customer_id&user_id=eq." + referrer + "&stripe_customer_id=not.is.null&limit=1");
  const cus = subs?.[0]?.stripe_customer_id;
  if (!cus) return;                                                      // 会員になったときに足す
  for (const x of rows) {
    await stripePost("customers/" + cus + "/balance_transactions",
      new URLSearchParams({ amount: String(-REF_CREDIT), currency: "jpy", description: "ご紹介の特典" }), "ref-credit-" + x.id);
    await sb("referrals?id=eq." + x.id, { method: "PATCH", body: JSON.stringify({ credited: true, credited_at: new Date().toISOString() }) });
  }
}

// 紹介パートナー（2026-12-14。supabase/affiliate.sql）
// 申し込みの metadata[aff] から「だれの紹介か」を決め（最初の1回だけ。あとから変わらない）、1回払いの支払いの報酬を記録する。
// 月額の更新の支払いは、Edge Function affiliate（run）が Stripe の請求書から拾う。送金も affiliate が行う
async function affiliateFromCheckout(o: any) {
  const userId = o.client_reference_id || o.metadata?.user_id;
  if (!userId) return;
  const kind = o.metadata?.kind === "exam" ? "exam" : o.metadata?.kind === "sdb_pdf" ? "pdf" : o.metadata?.kind === "report_buyout" ? "report"
    : o.metadata?.kind === "sdb_buyout" ? "buyout" : o.mode === "subscription" ? "subscription" : "";
  if (!kind || o.metadata?.course === "advisor") return;                 // 有料顧問チャットは対象にしない
  const code = String(o.metadata?.aff || "").toUpperCase();
  if (/^[A-Z0-9]{3,20}$/.test(code)) {
    const a = (await sb("affiliates?select=id,user_id&active=eq.true&code=eq." + code))?.[0];
    if (a && a.user_id !== userId) {
      await sb("affiliate_customers?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({ user_id: userId, affiliate_id: a.id }) });
    }
  }
  if (o.mode !== "payment" || o.payment_status !== "paid" || !(o.amount_total > 0)) return;
  await affiliateSale(userId, "cs:" + o.id, kind, o.metadata?.course || (kind === "exam" ? o.metadata?.round?.split("-")[0] : null), o.amount_total,
    typeof o.payment_intent === "string" ? o.payment_intent : o.payment_intent?.id || null, null, o.created);
}
// 紹介で買った人の支払いを1件、報酬として記録する（同じ支払いは source で1回だけ）
async function affiliateSale(userId: string, source: string, kind: string, course: string | null, amount: number, pi: string | null, charge: string | null, created?: number) {
  const c = (await sb("affiliate_customers?select=affiliate_id,created_at&user_id=eq." + userId))?.[0];
  if (!c) return;
  const a = (await sb("affiliates?select=id,rate_pct,months,active&id=eq." + c.affiliate_id))?.[0];
  if (!a || !a.active) return;
  const st = (await sb("affiliate_settings?select=rate_pct,months,hold_days,intro_rate_pct,intro_months,intro_until&id=eq.1"))?.[0]
    || { rate_pct: 15, months: null, hold_days: 14, intro_rate_pct: 50, intro_months: 3, intro_until: null };
  const months = a.months ?? st.months;
  const paidAt = created ? new Date(created * 1000) : new Date();
  // はじめの期間（2026-12-14 佐藤さん「初めの3ヶ月は50%」）：買った人ごとに最初の支払いから intro_months か月。intro_until があれば制度の開始からの読み
  const introEnd = st.intro_until ? new Date(st.intro_until) : (() => { const d = new Date(c.created_at); d.setMonth(d.getMonth() + Number(st.intro_months || 0)); return d; })();
  const rate = paidAt < introEnd ? Math.max(Number(st.intro_rate_pct), Number(a.rate_pct ?? 0)) : Number(a.rate_pct ?? st.rate_pct);
  if (months === 0) {
    const had = await sb("affiliate_sales?select=id&status=neq.void&user_id=eq." + userId + "&limit=1");
    if (had?.length) return;
  } else if (months != null) {
    const end = new Date(c.created_at); end.setMonth(end.getMonth() + Number(months));
    if (paidAt > end) return;
  }
  const commission = Math.floor(amount * rate / 100);
  if (commission <= 0) return;
  await sb("affiliate_sales?on_conflict=source", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ affiliate_id: a.id, user_id: userId, source, kind, course, amount, rate_pct: rate, commission, payment_intent: pi, charge,
      available_at: new Date(Date.now() + Number(st.hold_days) * 864e5).toISOString() }) });
}

// Stripe の契約（subscription）から、表の1行を作る
function fromSubscription(sub: any, userId: string) {
  const item = sub.items?.data?.[0];
  const end = sub.current_period_end ?? item?.current_period_end;           // API の版によって置き場所が違う
  const lookup: string = item?.price?.lookup_key || "";
  // 講座：契約に付けた印 → 価格の検索キーの頭（marketer_monthly なら marketer）→ どちらも無ければ検定対策講座
  const head = lookup.split("_")[0];
  const course = COURSES.includes(sub.metadata?.course) ? sub.metadata.course : COURSES.includes(head) ? head : "sdb";
  return {
    user_id: userId,
    course,
    status: sub.status,
    plan: lookup.endsWith("_yearly") ? "yearly" : lookup.endsWith("_monthly") ? "monthly" : (item?.price?.recurring?.interval === "year" ? "yearly" : "monthly"),
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
    stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer?.id,
    stripe_subscription_id: sub.id,
    paused: !!sub.pause_collection,                                         // 一時停止中は会員として扱わない
  };
}

// 支払いの遅れが始まった日を残す（7日を過ぎたら読めなくするため）
async function withPastDue(row: Record<string, unknown>) {
  if (row.status !== "past_due") return { ...row, past_due_since: null };
  const SB = Deno.env.get("SUPABASE_URL")!, SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  const cur = await fetch(SB + "/rest/v1/subscriptions?select=status,past_due_since&user_id=eq." + row.user_id + "&course=eq." + row.course, { headers: { apikey: SR } }).then((r) => r.json());
  const since = Array.isArray(cur) && cur[0]?.status === "past_due" && cur[0]?.past_due_since;
  return { ...row, past_due_since: since || new Date().toISOString() };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const body = await req.text();
  const ok = await verify(body, req.headers.get("Stripe-Signature") || "", Deno.env.get("STRIPE_WEBHOOK_SECRET") || "");
  if (!ok) return new Response("bad signature", { status: 400 });
  const ev = JSON.parse(body);
  try {
    const o = ev.data?.object || {};
    if (ev.type === "checkout.session.completed" && o.mode === "payment" && o.metadata?.kind === "report_buyout") {
      // 業界別レポートの買い切り：支払いが済んでいれば、読める記録を残す
      const userId = o.client_reference_id || o.metadata?.user_id;
      if (userId && o.payment_status === "paid" && /^[a-z0-9-]{2,30}$/.test(o.metadata?.report_id || "")) {
        await sb("report_purchases?on_conflict=user_id,report_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ user_id: userId, report_id: o.metadata.report_id, stripe_session: o.id }) });
      }
    } else if (ev.type === "checkout.session.completed" && o.mode === "payment" && o.metadata?.kind === "exam") {
      // 独自資格の受験料：支払いが済んでいれば受験番号を付けて paid にする（画面を閉じた人も、ここで確定する）。
      // Edge Function "exam" の confirm と同じ番号の付け方。受付のメールは非公開のリポジトリの ops/exam/notify.py が送る
      const entryId = String(o.metadata?.entry_id || "");
      if (o.payment_status === "paid" && /^[0-9a-f-]{36}$/.test(entryId)) {
        const rows = await sb("exam_entries?select=id,seq,status,stripe_session_id,exam_rounds(prefix)&id=eq." + entryId);
        const e = rows?.[0];
        if (e && e.status === "pending") {
          const examNo = `${e.exam_rounds?.prefix || "X"}-${String(e.seq).padStart(5, "0")}`;
          const now = new Date().toISOString();
          await sb("exam_entries?id=eq." + e.id + "&status=eq.pending", { method: "PATCH", headers: { Prefer: "return=minimal" },
            body: JSON.stringify({ status: "paid", exam_no: examNo, amount: o.amount_total, paid_at: now, updated_at: now, stripe_session_id: o.id,
              email: o.customer_details?.email || o.customer_email || null }) });
        } else if (e && e.status !== "pending" && e.stripe_session_id && e.stripe_session_id !== o.id && o.payment_intent) {
          // 二重決済（同じ申し込みに、別の支払いの画面からもう一度払った）：あとの支払いを自動で全額返金する（2026-12-13 佐藤さんの決定。運営の手を通さない）
          await stripePost("refunds", new URLSearchParams({ payment_intent: String(o.payment_intent), reason: "duplicate", "metadata[kind]": "exam_duplicate", "metadata[entry_id]": e.id }), "exam-dup-" + o.id);
        }
      }
    } else if (ev.type === "checkout.session.completed" && o.mode === "payment" && o.metadata?.kind === "sdb_pdf") {
      // PDF 版：支払いが済んでいれば注文を記録する。透かしとメールは非公開のリポジトリの定期処理が行う
      const userId = o.client_reference_id || o.metadata?.user_id;
      const email = o.customer_details?.email || o.customer_email;
      if (userId && email && o.payment_status === "paid") {
        const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "");
        const orderNo = "P-" + d + "-" + String(o.id).slice(-6).toUpperCase();
        await sb("pdf_orders?on_conflict=stripe_session", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ order_no: orderNo, user_id: userId, email, name: String(o.metadata?.name || email).slice(0, 40), amount: o.amount_total || 0, stripe_session: o.id }) });
      }
    } else if (ev.type === "checkout.session.completed" && o.mode === "payment" && o.metadata?.kind === "sdb_buyout") {
      // 検定対策講座の買い切り：支払いが済んでいれば、購入日から1年の会員にする（自動の更新なし）。
      // 次回の試験日が出たら、試験日の90日後のほうが遅い人は SQL で期限を延ばす（CLAUDE.md）
      const userId = o.client_reference_id || o.metadata?.user_id;
      if (userId && o.payment_status === "paid") {
        const end = new Date((o.created ? o.created * 1000 : Date.now()) + 365 * 864e5);
        await save({ user_id: userId, course: "sdb", status: "active", plan: "buyout", current_period_end: end.toISOString(),
          stripe_customer_id: typeof o.customer === "string" ? o.customer : o.customer?.id || null, stripe_subscription_id: null,
          paused: false, past_due_since: null });
        const by = o.metadata?.ref_by;
        if (by && by !== userId) {
          await sb("referrals?on_conflict=referred", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
            body: JSON.stringify({ referrer: by, referred: userId, course: "sdb" }) });
          await payReferrer(by);
        }
        await payReferrer(userId);
      }
    } else if (ev.type === "checkout.session.completed" && o.mode === "subscription") {
      const userId = o.client_reference_id || o.metadata?.user_id;
      if (userId && o.subscription) {
        const sub = await stripeGet("subscriptions/" + o.subscription);
        const row = fromSubscription(sub, userId);
        await save(await withPastDue(row));
        // 紹介で申し込んだ人なら、紹介の記録を残して、紹介した人に特典を足す
        const by = o.metadata?.ref_by;
        if (by && by !== userId) {
          await sb("referrals?on_conflict=referred", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
            body: JSON.stringify({ referrer: by, referred: userId, course: row.course }) });
          await payReferrer(by);
        }
        // この人が前に紹介していて、まだ特典を受け取っていなければ、いま足す
        await payReferrer(userId);
      }
    } else if (ev.type.startsWith("customer.subscription.")) {
      const userId = o.metadata?.user_id;
      if (userId) {
        const sub = await stripeGet("subscriptions/" + o.id);       // 最新の状態を取り直す（順番が前後しても正しくなる）
        const row = fromSubscription(sub, userId);
        // 期限内の買い切りの行は、前の月額の契約の知らせ（解約など）で上書きしない
        const now0 = await sb("subscriptions?select=plan,current_period_end,stripe_subscription_id&user_id=eq." + userId + "&course=eq." + row.course);
        const b = now0?.[0];
        const keepBuyout = b && b.plan === "buyout" && b.current_period_end && new Date(b.current_period_end) > new Date() && b.stripe_subscription_id !== sub.id;
        if (!keepBuyout) await save(await withPastDue(row));
      }
    }
    // 紹介パートナー：どの種類の申し込みでも、紹介の印があれば記録する（ほかの処理のあと。失敗したら Stripe が送り直し、同じ支払いは二度数えない）
    if (ev.type === "checkout.session.completed") await affiliateFromCheckout(o);
    return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });      // Stripe が時間をおいて送り直す
  }
});
