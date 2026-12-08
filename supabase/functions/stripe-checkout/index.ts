// 会員の申し込み：ログインしている人のために、Stripe の申し込み画面（Checkout）を作って、その URL を返す。
// 必要な秘密の値（Supabase の Edge Functions → Secrets に、利用者が入れる）：STRIPE_SECRET_KEY
// SUPABASE_URL、SUPABASE_ANON_KEY、SUPABASE_SERVICE_ROLE_KEY は Supabase が自動で入れる。
// Supabase の鍵（古い形式の鍵が無いプロジェクトでは、新しい形式の鍵を使う）
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
const ALLOWED = ["https://spacify-jp.github.io", "http://localhost:8811"];
// Stripe の価格の検索キー（lookup key）。講座ごとに月額と年額
const PLANS: Record<string, Record<string, string>> = {
  sdb: { monthly: "sdb_monthly", yearly: "sdb_yearly" },
  marketer: { monthly: "marketer_monthly", yearly: "marketer_yearly" },
  analysis: { monthly: "analysis_monthly", yearly: "analysis_yearly" },
  advisor: { monthly: "advisor_monthly" },        // 有料顧問チャット（月額だけ）
};
// 価格が Stripe に無ければ、ここで作る（有料顧問チャット。税込の金額）
const AUTO_PRICES: Record<string, { amount: number; name: string; interval: string }> = {
  advisor_monthly: { amount: 9800, name: "衛星データ利活用 有料顧問チャット（月3問まで）", interval: "month" },
};
async function ensurePrice(lookup: string) {
  const prices = await stripe("prices", new URLSearchParams({ "lookup_keys[]": lookup, active: "true" }), "GET");
  if (prices.data?.length) return prices.data[0].id;
  const a = AUTO_PRICES[lookup];
  if (!a) throw new Error("価格が見つかりません: " + lookup);
  const prod = await stripe("products", new URLSearchParams({ name: a.name, "metadata[course]": lookup.split("_")[0] }));
  const price = await stripe("prices", new URLSearchParams({
    product: prod.id, currency: "jpy", unit_amount: String(a.amount), "recurring[interval]": a.interval,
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

async function stripe(path: string, params?: URLSearchParams, method = "POST") {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("STRIPE_SECRET_KEY が設定されていません");
  const url = "https://api.stripe.com/v1/" + path + (method === "GET" && params ? "?" + params : "");
  const r = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20" },
    body: method === "GET" ? undefined : params,
  });
  const data = await r.json();
  if (!r.ok) throw new Error("Stripe: " + (data.error?.message || r.status));
  return data;
}

// 紹介の特典のクーポン（無ければ作る）。初回のお支払いだけ560円引き
const REF_COUPON = "REF_FRIEND_560";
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

    const { plan, back, course: c, ref } = await req.json().catch(() => ({}));
    const course = typeof c === "string" && c in PLANS ? c : "sdb";
    const lookup = PLANS[course][plan as string];
    if (!lookup) return json({ error: "plan" }, 400, origin);
    // 戻り先は、このサイトの中だけ
    const base = typeof back === "string" && ALLOWED.some((a) => back.startsWith(a + "/")) ? back
      : "https://spacify-jp.github.io/sdb-course/" + (course === "advisor" ? "my/advisor/" : "my/plan/");

    // 2. この講座の会員なら、二重に申し込ませない（ほかの講座の契約があれば、Stripe の顧客はそれを使う）
    const rows = await fetch(SB + "/rest/v1/subscriptions?select=course,status,stripe_customer_id&user_id=eq." + user.id, {
      headers: { apikey: SR },
    }).then((r) => r.json());
    const list = Array.isArray(rows) ? rows : [];
    const cur = list.find((x: any) => x.course === course);
    if (cur && ["active", "trialing", "past_due"].includes(cur.status)) return json({ error: "already" }, 409, origin);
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
        "お申し込みの日から自動で更新され、更新のたびに同じ金額をお支払いいただきます。解約は学習ページの「会員プラン」からいつでもでき、次の更新日からは請求されません。お申し込みにより、[利用規約](https://spacify-jp.github.io/sdb-course/terms/)と[プライバシーポリシー](https://spacify-jp.github.io/sdb-course/privacy/)に同意したことになります。",
    });
    // 友だちの紹介：紹介の番号が正しく、本人ではなく、どの講座も初めての申し込みなら、初回を560円引きにする
    // 有料顧問チャットには付けない
    if (course !== "advisor" && typeof ref === "string" && /^[0-9a-f]{8}$/.test(ref) && list.length === 0) {
      const who = await fetch(SB + "/rest/v1/profiles?select=id&ref_code=eq." + ref, { headers: { apikey: SR } }).then((r) => r.json()).catch(() => []);
      const referrer = Array.isArray(who) && who[0]?.id;
      if (referrer && referrer !== user.id) {
        await coupon();
        p.set("discounts[0][coupon]", REF_COUPON);
        p.set("metadata[ref_by]", referrer);
      }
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
