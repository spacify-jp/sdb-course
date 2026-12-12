// LINE の公式アカウントの webhook。友だち追加（follow）のときに、最初のあいさつを返す（2026-12-10）。
//   1通目：あいさつと、Web の「会員の学び場」の案内（会員登録＝メールアドレスでのログインへ誘導）
//   2通目：ボタン（無料で会員登録・10問力試し・宇宙業界の仕事入門）
// 「コミュニティ」とは書かない。勉強仲間・Q&A はまだ作っていないため（2026-12-10、佐藤さんの決定：今ある会員の学び場として書く）。
// この関数は「JWT の確認」を切って載せる（LINE はログインしていないため）。代わりに x-line-signature を確かめる。
// 必要な秘密の値：LINE_CHANNEL_SECRET、LINE_CHANNEL_ACCESS_TOKEN（GitHub の Secrets の記事の配信と同じチャネル）
// LINE Developers の「Messaging API 設定」で、Webhook URL を https://<プロジェクト>.supabase.co/functions/v1/line-webhook にし、
// 「Webhookの利用」をオン。LINE Official Account Manager の「あいさつメッセージ」はオフにする（二重に届くため）。
// 文面を変えたら、sdb-course の CLAUDE.md の「LINE」の行と、scripts/build.py の LINE の案内の言い方もそろえる。
const SITE = Deno.env.get("SITE_URL") || "https://satellite-to-decision.com/";
const FROM = "?from=LINE-welcome";
const enc = new TextEncoder();

export const WELCOME = [
  "友だち追加ありがとうございます。Satellite to Decision です。衛星を軸に。",
  "",
  "火曜と金曜の朝に、衛星データの新しいニュースや活用事例を1本ずつお届けします（無料）。",
  "",
  "▼ Web で、会員の学び場を運営中です",
  "衛星データのことを社内で聞ける人がいない方、会社の研修がなくひとりで学ぶ方のための場所です。",
  "・サテライトデータビジネス検定 対策講座（非公式）の第1〜2章と10問力試しは無料",
  "・第1章は音声版解説つき。移動中も耳で学べます",
  "・会員登録はメールアドレスだけ。学習の記録が残り、スマホとパソコンで続きから進められます",
  "・続きの第3〜11章と模擬試験は会員プラン（月額780円・税込）",
  "",
  "無料で会員登録する",
  SITE + "login/" + FROM,
].join("\n");

const BUTTONS = {
  type: "template",
  altText: "無料で会員登録する／まず10問力試し／宇宙業界の仕事入門",
  template: {
    type: "buttons",
    text: "どこから始めますか？（どれも無料）",
    actions: [
      { type: "uri", label: "無料で会員登録する", uri: SITE + "login/" + FROM },
      { type: "uri", label: "まず10問力試し", uri: SITE + "learn/" + FROM + "#quiz" },
      { type: "uri", label: "宇宙業界の仕事入門", uri: SITE + "career/intro/" + FROM },
    ],
  },
};

async function validSignature(body: string, sig: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
  const b64 = btoa(String.fromCharCode(...mac));
  return sig.length === b64.length && [...sig].reduce((a, c, i) => a | (c.charCodeAt(0) ^ b64.charCodeAt(i)), 0) === 0;
}

async function reply(token: string) {
  const r = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: { Authorization: "Bearer " + Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN"), "Content-Type": "application/json" },
    body: JSON.stringify({ replyToken: token, messages: [{ type: "text", text: WELCOME }, BUTTONS] }),
  });
  if (!r.ok) console.error("LINE reply", r.status, await r.text());
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const secret = Deno.env.get("LINE_CHANNEL_SECRET");
  const body = await req.text();
  if (!secret || !(await validSignature(body, req.headers.get("x-line-signature") || "", secret))) {
    return new Response("bad signature", { status: 401 });
  }
  let events: { type: string; replyToken?: string }[] = [];
  try { events = JSON.parse(body).events || []; } catch { return new Response("bad body", { status: 400 }); }
  // LINE の「検証」ボタンは events が空で来る。200 を返すだけ
  await Promise.all(events.filter((e) => e.type === "follow" && e.replyToken).map((e) => reply(e.replyToken!)));
  return new Response("ok");
});
