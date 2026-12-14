// 会員の申し込み：ログインしている人のために、Stripe の申し込み画面（Checkout）を作って、その URL を返す。
// 必要な秘密の値（Supabase の Edge Functions → Secrets に、利用者が入れる）：STRIPE_SECRET_KEY
// SUPABASE_URL、SUPABASE_ANON_KEY、SUPABASE_SERVICE_ROLE_KEY は Supabase が自動で入れる。
// Supabase の鍵（古い形式の鍵が無いプロジェクトでは、新しい形式の鍵を使う）
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
// 2026-12-12 に独自ドメインへ移した。前のアドレス（GitHub Pages）は転送されるが、開いたままの画面のために残す
const SITE = Deno.env.get("SITE_URL") || "https://satellite-to-decision.com/";
const ALLOWED = ["https://satellite-to-decision.com", "https://www.satellite-to-decision.com", "https://spacify-jp.github.io", "http://localhost:8811"];
// Stripe の価格の検索キー（lookup key）。講座ごとに月額と年額
const PLANS: Record<string, Record<string, string>> = {
  // 検定対策講座：2026-12-14 から月額1,480円と買い切り3,800円。年額（sdb_yearly）の新しい受付は終了。月額の新しい価格は検索キーを分けた（前の560円・780円の価格は既存の契約に残る）
  sdb: { monthly: "sdb_monthly_1480", buyout: "-" },
  marketer: { monthly: "marketer_monthly", yearly: "marketer_yearly" },
  // 解析エンジニア講座：2026-12-13 に「超入門」月額480円（年額なし）へ作り直した。前の月額3,980円・年額39,800円の価格は既存の契約に残る（新しくは受け付けない）
  analysis: { monthly: "analysis_monthly_480" },
  advisor: { monthly: "advisor_monthly" },        // 有料顧問チャット（月額だけ）
  report: { monthly: "report_monthly", buyout: "-" },
  pdf: { buyout: "-" },                            // 検定対策講座の本の PDF 版（買い切り1,980円。透かし入りで受け渡す）   // 業界別レポート 個人版（月額。buyout は1業界の買い切りで、価格は reports 表から）
};
// 英語での販売（2026-12-09 決定：海外の消費税は Stripe Managed Payments に任せる。Stripe が販売者になり、各国の税の計算・申告・納付をする）
// lang: "en" の申し込みだけ Managed Payments にする。日本語の申し込みは今までどおり（円・日本の消費税込み）
// 受け付ける講座とプラン。英語の申し込みの画面は、英語の会員の章ができてから出す（それまでは使われない）
const EN_PLANS: Record<string, Record<string, string>> = {
  sdb: { monthly: "sdb_monthly_usd" },
};
const MANAGED_VERSION = "2025-03-31.basil";   // Managed Payments に要る API の版（この申し込みだけで使う）
const COURSE_TAX_CODE = "txcd_20060358";      // On demand Online Courses - written material（Managed Payments の対象の税コード）
// 価格が Stripe に無ければ、ここで作る（有料顧問チャット。税込の金額。currency を省くと円）
const AUTO_PRICES: Record<string, { amount: number; name: string; interval: string; currency?: string; tax_code?: string }> = {
  sdb_monthly_1480: { amount: 1480, name: "サテライトデータビジネス検定 対策講座 会員プラン（月額）", interval: "month" },
  advisor_monthly: { amount: 9800, name: "衛星データ利活用 有料顧問チャット（月3問まで）", interval: "month" },
  analysis_monthly_480: { amount: 480, name: "衛星データ解析エンジニア講座 超入門 会員プラン（月額）", interval: "month" },
  report_monthly: { amount: 2400, name: "業界別 衛星データ利活用レポート 個人版（月額・公開中のレポートをすべて読める）", interval: "month" },
  // 英語版（米ドル。金額はセント。各国の税は Managed Payments が価格の内側で計算する）
  sdb_monthly_usd: { amount: 499, currency: "usd", tax_code: COURSE_TAX_CODE, name: "Satellite Data Business: An Introduction – Membership (monthly)", interval: "month" },
};
const PDF_PRICE = 1980;   // PDF 版（税込）
const SDB_BUYOUT_PRICE = 3800;   // 検定対策講座の買い切り（税込。期間は購入日から1年。webhook が subscriptions に plan=buyout で入れる）
async function ensurePrice(lookup: string) {
  const prices = await stripe("prices", new URLSearchParams({ "lookup_keys[]": lookup, active: "true" }), "GET");
  if (prices.data?.length) return prices.data[0].id;
  const a = AUTO_PRICES[lookup];
  if (!a) throw new Error("価格が見つかりません: " + lookup);
  const pp = new URLSearchParams({ name: a.name, "metadata[course]": lookup.split("_")[0] });
  if (a.tax_code) pp.set("tax_code", a.tax_code);
  const prod = await stripe("products", pp);
  const price = await stripe("prices", new URLSearchParams({
    product: prod.id, currency: a.currency || "jpy", unit_amount: String(a.amount), "recurring[interval]": a.interval,
    lookup_key: lookup, transfer_lookup_key: "true", tax_behavior: "inclusive",
  }));
  return price.id;
}

const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

async function stripe(path: string, params?: URLSearchParams, method = "POST", version = "2024-06-20") {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("STRIPE_SECRET_KEY が設定されていません");
  const url = "https://api.stripe.com/v1/" + path + (method === "GET" && params ? "?" + params : "");
  const r = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": version },
    body: method === "GET" ? undefined : params,
  });
  const data = await r.json();
  if (!r.ok) throw new Error("Stripe: " + (data.error?.message || r.status));
  return data;
}

// 紹介の特典のクーポン（無ければ作る）。初回のお支払いだけ560円引き
const REF_COUPON = "REF_FRIEND_560";
// 本の巻末の特典コード：検定対策講座の会員プランの最初の1か月を無料にする（30日のお試し期間）。この講座を初めて申し込む人だけ
const BOOK_CODES = new Set(["BOOK1M"]);
// 紹介パートナー（インフルエンサー。2026-12-14。supabase/affiliate.sql）：?aff=<コード> のリンクか、特典コードの欄に入れたコード。
// 申し込みに metadata[aff] を付け、stripe-webhook が「だれの紹介か」と報酬を記録する。初めての申し込みなら、フォロワーの初回を discount_pct ％引き
type Aff = { id: number; code: string; user_id: string | null; discount: number };
async function affOf(raw: unknown, uid: string): Promise<Aff | null> {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(code) || BOOK_CODES.has(code)) return null;
  const SB = Deno.env.get("SUPABASE_URL")!, SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  const h = { headers: { apikey: SR, Authorization: "Bearer " + SR } };
  const a = await fetch(SB + "/rest/v1/affiliates?select=id,code,user_id&active=eq.true&code=eq." + code, h).then((r) => r.json()).catch(() => []);
  const row = Array.isArray(a) && a[0];
  if (!row || row.user_id === uid) return null;                       // 自分のコードでは申し込めない
  const st = await fetch(SB + "/rest/v1/affiliate_settings?select=discount_pct&id=eq.1", h).then((r) => r.json()).catch(() => []);
  return { ...row, discount: Number(Array.isArray(st) && st[0]?.discount_pct) || 0 };
}
// 申し込みにパートナーの印を付ける。first（どの講座も初めて）なら割引のクーポンも付けて true を返す
async function applyAff(q: URLSearchParams, aff: Aff | null, first: boolean, sub: boolean) {
  if (!aff) return false;
  q.set("metadata[aff]", aff.code);
  if (sub) q.set("subscription_data[metadata][aff]", aff.code);
  if (!first || aff.discount <= 0) return false;
  const id = "AFF_" + aff.discount + "PCT";
  try { await stripe("coupons/" + id, undefined, "GET"); }
  catch { await stripe("coupons", new URLSearchParams({ id, percent_off: String(aff.discount), duration: "once", name: `紹介パートナーの特典（初回${aff.discount}%引き）` })).catch(() => {}); }
  q.set("discounts[0][coupon]", id);
  return true;
}
async function coupon() {
  try { await stripe("coupons/" + REF_COUPON, undefined, "GET"); }
  catch {
    await stripe("coupons", new URLSearchParams({ id: REF_COUPON, amount_off: "560", currency: "jpy", duration: "once", name: "ご紹介の特典（初回560円引き）" }))
      .catch(() => {});   // 同時に作られたときは、もうあるので良い
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "method" }, 405, origin);
  try {
    // 1. ログインしている人を確かめる
    const SB = Deno.env.get("SUPABASE_URL")!, ANON = keyOf("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS"), SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
    const u = await fetch(SB + "/auth/v1/user", { headers: { Authorization: req.headers.get("Authorization") || "", apikey: ANON } });
    if (!u.ok) return json({ error: "login" }, 401, origin);
    const user = await u.json();

    const { plan, back, course: c, ref, item, name, code, lang, aff: affRaw } = await req.json().catch(() => ({}));
    const course = typeof c === "string" && c in PLANS ? c : "sdb";

    // 英語の申し込み（Stripe Managed Payments）。紹介の割引と本の特典は付けない（円のクーポンのため）
    if (lang === "en") {
      const enLookup = EN_PLANS[course]?.[plan as string];
      if (!enLookup) return json({ error: "plan" }, 400, origin);
      const rowsE = await fetch(SB + "/rest/v1/subscriptions?select=course,status,plan,current_period_end&user_id=eq." + user.id, { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      const curE = (Array.isArray(rowsE) ? rowsE : []).find((x: any) => x.course === course);
      if (curE && ["active", "trialing", "past_due"].includes(curE.status) && !(curE.current_period_end && new Date(curE.current_period_end) <= new Date())) return json({ error: "already" }, 409, origin);
      const enBase = typeof back === "string" && ALLOWED.some((a) => back.startsWith(a + "/")) ? back : SITE + "en/";
      const pe = new URLSearchParams({
        mode: "subscription",
        "managed_payments[enabled]": "true",
        "line_items[0][price]": await ensurePrice(enLookup),
        "line_items[0][quantity]": "1",
        success_url: enBase + "?done=1",
        cancel_url: enBase + "?cancel=1",
        client_reference_id: user.id,
        "metadata[user_id]": user.id,
        "metadata[course]": course,
        "metadata[lang]": "en",
        "subscription_data[metadata][user_id]": user.id,
        "subscription_data[metadata][course]": course,
        "subscription_data[metadata][lang]": "en",
        locale: "en",
        "custom_text[submit][message]": "Your membership renews automatically each month at the same price until you cancel. You can cancel at any time, and you will not be charged from the next renewal date. Stripe processes this payment as the merchant of record and handles applicable taxes.",
      });
      // 円の契約がある Stripe の顧客は、通貨が違うので使わない（メールアドレスで新しく作る）
      if (user.email) pe.set("customer_email", user.email);
      const se = await stripe("checkout/sessions", pe, "POST", MANAGED_VERSION);
      return json({ url: se.url }, 200, origin);
    }
    const lookup = PLANS[course][plan as string];
    if (!lookup) return json({ error: "plan" }, 400, origin);
    // 戻り先は、このサイトの中だけ
    const base = typeof back === "string" && ALLOWED.some((a) => back.startsWith(a + "/")) ? back
      : SITE + (course === "advisor" ? "my/advisor/" : course === "report" ? "reports/" : "my/plan/");
    // 紹介パートナー：リンクのコード、なければ特典コードの欄に入れたコード（本の特典コードは別）。有料顧問チャットは対象にしない
    const typedAff = typeof code === "string" && code.trim() && !BOOK_CODES.has(code.trim().toUpperCase()) ? code : null;
    const aff = course === "advisor" ? null : await affOf(typedAff || affRaw, user.id);
    if (typedAff && !aff) return json({ error: "code" }, 400, origin);
    const bookCode = typedAff ? "" : code;

    // PDF 版（1回払い）。透かしに入れるお名前を受け取る。受け渡しは非公開のリポジトリの定期処理（supabase/shop.sql）
    if (course === "pdf") {
      const nm = typeof name === "string" ? name.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40) : "";
      if (!nm) return json({ error: "name" }, 400, origin);
      const cs = await fetch(SB + "/rest/v1/subscriptions?select=stripe_customer_id&user_id=eq." + user.id + "&stripe_customer_id=not.is.null", { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      const pb = SITE + "shop/pdf/";
      const q = new URLSearchParams({
        mode: "payment",
        "line_items[0][price_data][currency]": "jpy",
        "line_items[0][price_data][unit_amount]": String(PDF_PRICE),
        "line_items[0][price_data][tax_behavior]": "inclusive",
        "line_items[0][price_data][product_data][name]": "衛星データビジネスの基礎（サテライトデータビジネス検定 対策講座）PDF版",
        "line_items[0][quantity]": "1",
        success_url: pb + "?done=1",
        cancel_url: pb + "?cancel=1",
        client_reference_id: user.id,
        "metadata[user_id]": user.id,
        "metadata[kind]": "sdb_pdf",
        "metadata[name]": nm,
        locale: "ja",
        "custom_text[submit][message]":
          "1回だけのお支払いです（自動の更新はありません）。お支払いのあと、お名前と注文番号の透かしを入れた PDF を、多くの場合1時間以内にメールでお送りします。デジタルの商品のため、お支払いのあとの返品はお受けしていません。お申し込みにより、[利用規約](https://satellite-to-decision.com/terms/)と[プライバシーポリシー](https://satellite-to-decision.com/privacy/)に同意したことになります。",
      });
      const cus = Array.isArray(cs) && cs[0]?.stripe_customer_id;
      await applyAff(q, aff, !cus, false);
      if (cus) q.set("customer", cus); else { if (user.email) q.set("customer_email", user.email); q.set("customer_creation", "always"); }
      const s2 = await stripe("checkout/sessions", q);
      return json({ url: s2.url }, 200, origin);
    }

    // 業界別レポートの買い切り（1回払い）。レポートの一覧（reports 表）で受付中のものだけ
    if (course === "report" && plan === "buyout") {
      if (typeof item !== "string" || !/^[a-z0-9-]{2,30}$/.test(item)) return json({ error: "item" }, 400, origin);
      const rep = await fetch(SB + "/rest/v1/reports?select=id,title,price,ready&id=eq." + item, { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      const r0 = Array.isArray(rep) && rep[0];
      if (!r0 || !r0.ready) return json({ error: "item" }, 400, origin);
      const had = await fetch(SB + "/rest/v1/report_purchases?select=report_id&user_id=eq." + user.id + "&report_id=eq." + item, { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      if (Array.isArray(had) && had.length) return json({ error: "already" }, 409, origin);
      const cs = await fetch(SB + "/rest/v1/subscriptions?select=stripe_customer_id&user_id=eq." + user.id + "&stripe_customer_id=not.is.null", { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      const q = new URLSearchParams({
        mode: "payment",
        "line_items[0][price_data][currency]": "jpy",
        "line_items[0][price_data][unit_amount]": String(r0.price),
        "line_items[0][price_data][tax_behavior]": "inclusive",
        "line_items[0][price_data][product_data][name]": "業界別 衛星データ利活用レポート 個人版（買い切り）：" + r0.title,
        "line_items[0][quantity]": "1",
        success_url: base + "?done=" + item,
        cancel_url: base + "?cancel=1",
        client_reference_id: user.id,
        "metadata[user_id]": user.id,
        "metadata[kind]": "report_buyout",
        "metadata[report_id]": item,
        locale: "ja",
        "custom_text[submit][message]":
          "1回だけのお支払いです（自動の更新はありません）。お支払いのあと、すぐに読めます。デジタルの商品のため、お支払いのあとの返品はお受けしていません。お申し込みにより、[利用規約](https://satellite-to-decision.com/terms/)と[プライバシーポリシー](https://satellite-to-decision.com/privacy/)に同意したことになります。",
      });
      const cus = Array.isArray(cs) && cs[0]?.stripe_customer_id;
      await applyAff(q, aff, !cus, false);
      if (cus) q.set("customer", cus); else { if (user.email) q.set("customer_email", user.email); q.set("customer_creation", "always"); }
      const s1 = await stripe("checkout/sessions", q);
      return json({ url: s1.url }, 200, origin);
    }

    // 検定対策講座の買い切り（1回払い）。今この講座の会員なら受けない。紹介の割引は初めての申し込みなら付ける。本の特典は月額だけ
    if (course === "sdb" && plan === "buyout") {
      if (typeof bookCode === "string" && bookCode.trim()) return json({ error: "code" }, 400, origin);
      const rows0 = await fetch(SB + "/rest/v1/subscriptions?select=course,status,current_period_end,stripe_customer_id&user_id=eq." + user.id, { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      const list0 = Array.isArray(rows0) ? rows0 : [];
      const cur0 = list0.find((x: any) => x.course === "sdb");
      if (cur0 && ["active", "trialing", "past_due"].includes(cur0.status) && (!cur0.current_period_end || new Date(cur0.current_period_end) > new Date())) return json({ error: "already" }, 409, origin);
      const q = new URLSearchParams({
        mode: "payment",
        "line_items[0][price_data][currency]": "jpy",
        "line_items[0][price_data][unit_amount]": String(SDB_BUYOUT_PRICE),
        "line_items[0][price_data][tax_behavior]": "inclusive",
        "line_items[0][price_data][product_data][name]": "サテライトデータビジネス検定 対策講座 会員プラン（買い切り）",
        "line_items[0][quantity]": "1",
        success_url: base + "?done=1",
        cancel_url: base + "?cancel=1",
        client_reference_id: user.id,
        "metadata[user_id]": user.id,
        "metadata[kind]": "sdb_buyout",
        "metadata[course]": "sdb",
        locale: "ja",
        "custom_text[submit][message]":
          "1回だけのお支払いです（自動の更新はありません）。お支払いのあと、すぐに第3〜11章と模擬試験が使えます。使える期間はお支払いの日から1年間で、次回の検定の日程が出たら、試験日の90日後のほうが遅ければその日まで延ばします。デジタルの商品のため、お支払いのあとの返金はお受けしていません。お申し込みにより、[利用規約](https://satellite-to-decision.com/terms/)と[プライバシーポリシー](https://satellite-to-decision.com/privacy/)に同意したことになります。",
      });
      const affDisc0 = await applyAff(q, aff, list0.length === 0, false);
      if (!affDisc0 && !aff && typeof ref === "string" && /^[0-9a-f]{8}$/.test(ref) && list0.length === 0) {
        const who = await fetch(SB + "/rest/v1/profiles?select=id&ref_code=eq." + ref, { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
        const referrer = Array.isArray(who) && who[0]?.id;
        if (referrer && referrer !== user.id) { await coupon(); q.set("discounts[0][coupon]", REF_COUPON); q.set("metadata[ref_by]", referrer); }
      }
      const cus0 = cur0?.stripe_customer_id || list0.find((x: any) => x.stripe_customer_id)?.stripe_customer_id;
      if (cus0) q.set("customer", cus0); else { if (user.email) q.set("customer_email", user.email); q.set("customer_creation", "always"); }
      const sb0 = await stripe("checkout/sessions", q);
      return json({ url: sb0.url }, 200, origin);
    }

    // 2. この講座の会員なら、二重に申し込ませない（ほかの講座の契約があれば、Stripe の顧客はそれを使う）
    const rows = await fetch(SB + "/rest/v1/subscriptions?select=course,status,plan,current_period_end,stripe_customer_id&user_id=eq." + user.id, {
      headers: { apikey: SR },
    }).then((r) => r.json());
    const list = Array.isArray(rows) ? rows : [];
    const cur = list.find((x: any) => x.course === course);
    const buyoutOver = cur?.plan === "buyout" && cur.current_period_end && new Date(cur.current_period_end) <= new Date();   // 期限の過ぎた買い切りは、もう一度申し込める
    if (cur && ["active", "trialing", "past_due"].includes(cur.status) && !buyoutOver) return json({ error: "already" }, 409, origin);
    const customer = cur?.stripe_customer_id || list.find((x: any) => x.stripe_customer_id)?.stripe_customer_id;

    // 3. 価格を探して、申し込み画面を作る
    const priceId = await ensurePrice(lookup);
    const p = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": "1",
      success_url: base + "?done=1",
      cancel_url: base + "?cancel=1",
      client_reference_id: user.id,
      "metadata[user_id]": user.id,
      "metadata[course]": course,
      "subscription_data[metadata][user_id]": user.id,
      "subscription_data[metadata][course]": course,
      locale: "ja",
      "custom_text[submit][message]":
        "お申し込みの日から自動で更新され、更新のたびに同じ金額をお支払いいただきます。解約は学習ページの「会員プラン」からいつでもでき、次の更新日からは請求されません。お申し込みにより、[利用規約](https://satellite-to-decision.com/terms/)と[プライバシーポリシー](https://satellite-to-decision.com/privacy/)に同意したことになります。",
    });
    // 友だちの紹介：紹介の番号が正しく、本人ではなく、どの講座も初めての申し込みなら、初回を560円引きにする
    // 有料顧問チャットには付けない
    // 紹介パートナーが先（友だちの紹介と重ねない）
    const affDisc = await applyAff(p, aff, list.length === 0, true);
    if (!aff && course !== "advisor" && course !== "report" && typeof ref === "string" && /^[0-9a-f]{8}$/.test(ref) && list.length === 0) {
      const who = await fetch(SB + "/rest/v1/profiles?select=id&ref_code=eq." + ref, { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      const referrer = Array.isArray(who) && who[0]?.id;
      if (referrer && referrer !== user.id) {
        await coupon();
        p.set("discounts[0][coupon]", REF_COUPON);
        p.set("metadata[ref_by]", referrer);
      }
    }
    // 本の特典コード
    if (typeof bookCode === "string" && bookCode.trim()) {
      const cd = bookCode.trim().toUpperCase();
      if (!BOOK_CODES.has(cd) || course !== "sdb" || cur || plan !== "monthly") return json({ error: "code" }, 400, origin);
      if (affDisc) p.delete("discounts[0][coupon]");   // 30日の無料と初回の割引は重ねない
      p.set("subscription_data[trial_period_days]", "30");
      p.set("subscription_data[metadata][book]", cd);
      p.set("metadata[book]", cd);
      p.set("custom_text[submit][message]", "本の特典で、最初の30日は無料です。31日目から選んだプランの料金がかかり、そのあとは自動で更新されます。無料の期間中に解約すれば、料金はかかりません。解約は学習ページの「会員プラン」からいつでもできます。お申し込みにより、[利用規約](https://satellite-to-decision.com/terms/)と[プライバシーポリシー](https://satellite-to-decision.com/privacy/)に同意したことになります。");
    }
    if (customer) p.set("customer", customer);
    else if (user.email) p.set("customer_email", user.email);
    const s = await stripe("checkout/sessions", p);
    return json({ url: s.url }, 200, origin);
  } catch (e) {
    console.error(e);
    return json({ error: "server", message: String((e as Error).message || e) }, 500, origin);
  }
});
