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

const COURSES = ["sdb", "marketer", "analysis"];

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
    if (ev.type === "checkout.session.completed" && o.mode === "subscription") {
      const userId = o.client_reference_id || o.metadata?.user_id;
      if (userId && o.subscription) {
        const sub = await stripeGet("subscriptions/" + o.subscription);
        await save(await withPastDue(fromSubscription(sub, userId)));
      }
    } else if (ev.type.startsWith("customer.subscription.")) {
      const userId = o.metadata?.user_id;
      if (userId) {
        const sub = await stripeGet("subscriptions/" + o.id);       // 最新の状態を取り直す（順番が前後しても正しくなる）
        await save(await withPastDue(fromSubscription(sub, userId)));
      }
    }
    return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });      // Stripe が時間をおいて送り直す
  }
});
