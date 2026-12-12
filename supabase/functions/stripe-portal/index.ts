// 会員の管理画面：解約や支払い方法の変更ができる Stripe の画面（カスタマーポータル）の URL を返す。
// 必要な秘密の値：STRIPE_SECRET_KEY（SUPABASE_* は自動）
// Supabase の鍵（古い形式の鍵が無いプロジェクトでは、新しい形式の鍵を使う）
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
// 2026-12-12 に独自ドメインへ移した。前のアドレス（GitHub Pages）は転送されるが、開いたままの画面のために残す
const SITE = Deno.env.get("SITE_URL") || "https://satellite-to-decision.com/";
const ALLOWED = ["https://satellite-to-decision.com", "https://www.satellite-to-decision.com", "https://spacify-jp.github.io", "http://localhost:8811"];
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  try {
    const SB = Deno.env.get("SUPABASE_URL")!, ANON = keyOf("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS"), SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
    const u = await fetch(SB + "/auth/v1/user", { headers: { Authorization: req.headers.get("Authorization") || "", apikey: ANON } });
    if (!u.ok) return json({ error: "login" }, 401, origin);
    const user = await u.json();
    const { back } = await req.json().catch(() => ({}));
    const ret = typeof back === "string" && ALLOWED.some((a) => back.startsWith(a + "/")) ? back : SITE + "my/plan/";

    const row = await fetch(SB + "/rest/v1/subscriptions?select=stripe_customer_id&stripe_customer_id=not.is.null&limit=1&user_id=eq." + user.id, {   // 講座が違っても Stripe の顧客は同じ
      headers: { apikey: SR },
    }).then((r) => r.json());
    const customer = Array.isArray(row) && row[0]?.stripe_customer_id;
    if (!customer) return json({ error: "none" }, 404, origin);

    const r = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      headers: { Authorization: "Bearer " + Deno.env.get("STRIPE_SECRET_KEY"), "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20" },
      body: new URLSearchParams({ customer, return_url: ret, locale: "ja" }),
    });
    const s = await r.json();
    if (!r.ok) throw new Error("Stripe: " + (s.error?.message || r.status));
    return json({ url: s.url }, 200, origin);
  } catch (e) {
    console.error(e);
    return json({ error: "server", message: String((e as Error).message || e) }, 500, origin);
  }
});
