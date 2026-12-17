// LINE の公式アカウントの webhook。友だち追加（follow）のときに、最初のあいさつを返す（2026-12-10）。
//   1通目：あいさつと、Web の「会員の学び場」の案内（会員登録＝メールアドレスでのログインへ誘導）
//   2通目：ボタン（無料で会員登録・10問力試し・宇宙業界の仕事入門）
// 「コミュニティ」とは書かない。勉強仲間・Q&A はまだ作っていないため（2026-12-10、佐藤さんの決定：今ある会員の学び場として書く）。
// この関数は「JWT の確認」を切って載せる（LINE はログインしていないため）。代わりに x-line-signature を確かめる。
// 必要な秘密の値：LINE_CHANNEL_SECRET、LINE_CHANNEL_ACCESS_TOKEN（GitHub の Secrets の記事の配信と同じチャネル）
// LINE Developers の「Messaging API 設定」で、Webhook URL を https://<プロジェクト>.supabase.co/functions/v1/line-webhook にし、
// 「Webhookの利用」をオン。LINE Official Account Manager の「あいさつメッセージ」はオフにする（二重に届くため）。
// 文面を変えたら、sdb-course の CLAUDE.md の「LINE」の行と、scripts/build.py の LINE の案内の言い方もそろえる。
// 2026-12-16 から「毎日の学習案内」（supabase/line.sql）も受ける：
//   サイトの「記録と設定」で出した6桁のコードが送られてきたら、本人とつなぐ（line_link_by_code）。
//   「停止」「再開」の言葉か、学習案内の下のボタン（postback の daily=off / daily=on）で、受け取るかを切り替える。友だちを外したら止める。
// 2026-12-17 から、火曜と金曜の記事の配信も一人ずつ止められる（postback の articles=off / on、「記事停止」「記事再開」。line_prefs）。
//   届いたできごとのたびに line_seen で友だちを覚える。「配信の設定」でいまの設定とボタンを出す。
//   この部分は SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY（自動で入る）を使う。
const SITE = Deno.env.get("SITE_URL") || "https://satellite-to-decision.com/";
const FROM = "?from=LINE-welcome";
const enc = new TextEncoder();

export const WELCOME = [
  "友だち追加ありがとうございます。Satellite to Decision です。衛星を軸に。",
  "",
  "火曜と金曜の朝に、衛星データの新しいニュースや活用事例を1本ずつお届けします（無料）。止めるときは「記事停止」と送ってください。",
  "",
  "▼ Web で、会員の学び場を運営中です",
  "衛星データのことを社内で聞ける人がいない方、会社の研修がなくひとりで学ぶ方のための場所です。",
  "・サテライトデータビジネス検定 対策講座の第1〜2章と10問力試しは無料",
  "・第1章は音声版解説つき。移動中も耳で学べます",
  "・会員登録はメールアドレスだけ。学習の記録が残り、スマホとパソコンで続きから進められます",
  "・続きの第3〜11章と模擬試験は会員プラン（月額1,480円・税込）",
  "",
  "無料で会員登録する",
  SITE + "login/" + FROM,
  "",
  "▼ このトークで、サットAIに質問できます",
  "衛星データや講座・料金のことを送ると、サットAIがその場で答えます（無料で3回。会員の方は LINE とつなぐと1日60回）。",
  "",
  "▼ 毎朝、次に学ぶステップを LINE で",
  "会員登録のあと、学習ページの「記録と設定」で LINE とつなぐと、次に読むステップと、その音声・動画を毎朝1通お届けします。いつでも止められます。",
  SITE + "my/settings/" + FROM + "#line",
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

async function send(token: string, messages: unknown[]) {
  const r = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: { Authorization: "Bearer " + Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN"), "Content-Type": "application/json" },
    body: JSON.stringify({ replyToken: token, messages }),
  });
  if (!r.ok) console.error("LINE reply", r.status, await r.text());
}

// ---- 毎日の学習案内（supabase/line.sql）
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
async function rpc(name: string, args: Record<string, unknown>) {
  const SB = Deno.env.get("SUPABASE_URL")!, SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  const r = await fetch(SB + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { apikey: SR, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error("Supabase " + name + ": " + r.status + " " + (await r.text()));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
// 配信の切り替えボタン（トークの下に出るクイックリプライ。2026-12-17 佐藤さんの依頼で、記事の配信のオンオフと設定の確認を足した）。
// いまの設定に合わせて、押して意味のあるほうだけを出す。postback の data は daily=on|off、articles=on|off、prefs=show。
// 非公開のリポジトリの ops/line/daily.py と scripts/ops/line_articles.py も同じ data を使う。
type State = { daily: "on" | "off" | "none"; articles: boolean };
const pb = (label: string, data: string, displayText: string) => ({ type: "action", action: { type: "postback", label, data, displayText } });
export function quick(st: State) {
  return { items: [
    st.daily === "on" ? pb("学習案内を止める", "daily=off", "停止") : pb("学習案内を受け取る", "daily=on", "再開"),
    st.articles ? pb("記事の配信を止める", "articles=off", "記事停止") : pb("記事の配信を受け取る", "articles=on", "記事再開"),
    pb("配信の設定を見る", "prefs=show", "配信の設定"),
  ] };
}
const SETTINGS = SITE + "my/settings/?from=line-daily#line";
const NOT_LINKED = "毎朝の学習案内は、サイトの学習ページとつなぐと届きます。\n「記録と設定」の「LINE とつなぐ」を押すと出る6桁のコードを、ここに送ってください。\n" + SETTINGS;
const ON_TEXT = "毎朝の学習案内を受け取る設定にしました。毎朝7時半ごろ、次に学ぶステップと、その音声・動画をお届けします。\n止めるときは「停止」と送るか、下のボタンを押してください。";
const offText = (st: State) => "毎朝の学習案内を止めました。" + (st.articles ? "火曜と金曜の記事の配信は今までどおり届きます。" : "") +
  "\nまた受け取るときは「再開」と送るか、下のボタンを押してください。";
const ART_ON = "火曜と金曜の朝の記事の配信を受け取る設定にしました。衛星データの新しいニュースや活用事例を1本ずつお届けします。\n止めるときは「記事停止」と送るか、下のボタンを押してください。";
const ART_OFF = "火曜と金曜の記事の配信を止めました。サットAIへの質問は、今までどおりこのトークで使えます。\nまた受け取るときは「記事再開」と送るか、下のボタンを押してください。";
export function prefsText(st: State) {
  const d = st.daily === "on" ? "受け取る" : st.daily === "off" ? "止めている" : "サイトとつなぐと届きます";
  return ["いまの配信の設定です。", "", "毎朝の学習案内　" + d, "火曜と金曜の記事の配信　" + (st.articles ? "受け取る" : "止めている"), "",
    "下のボタンで切り替えられます。"].join("\n") + (st.daily === "none" ? "\n\n学習案内をつなぐ方法\n" + SETTINGS : "");
}

// 送られた言葉から、することを決める（6桁のコード・学習案内と記事の配信の停止と再開・設定の確認）。関係ない言葉は null（サットAIへ）
type Intent = { kind: "link"; code: string } | { kind: "on" | "off" | "art-on" | "art-off" | "all-off" | "prefs" | "ev-join" | "ev-leave" };
export function intent(text: string): Intent | null {
  const t = text.normalize("NFKC").trim();
  const m = t.match(/^(?:連携コード|コード)?\s*(\d{6})$/);   // サイトのボタンで開くと「連携コード 123456」が入っている
  if (m) return { kind: "link", code: m[1] };
  if (/^(記事停止|記事の?(配信)?を?(止める|停止)|ニュースを?(止める|停止))$/.test(t)) return { kind: "art-off" };
  if (/^(記事再開|記事の?(配信)?を?(受け取る|再開|開始)|ニュースを?(受け取る|再開|開始))$/.test(t)) return { kind: "art-on" };
  if (/^(勉強会(を?(止める|停止|取り消す|キャンセル))|勉強会停止)$/.test(t)) return { kind: "ev-leave" };
  if (/^(勉強会|勉強会に?(参加|申し込む|申込))$/.test(t)) return { kind: "ev-join" };
  if (/^(配信停止|すべて停止|全部停止)$/.test(t)) return { kind: "all-off" };
  if (/^(配信の?設定(を見る)?|設定)$/.test(t)) return { kind: "prefs" };
  if (/^(停止|学習案内を?(止める|停止)|ストップ)$/.test(t)) return { kind: "off" };
  if (/^(再開|学習案内を?(受け取る|再開))$/.test(t)) return { kind: "on" };
  return null;
}

const state = async (line: string): Promise<State> => (await rpc("line_state", { p_line: line })) as State;
async function daily(line: string, on: boolean, token: string) {
  const r = await rpc("line_daily_by_line", { p_line: line, p_on: on });
  const st = await state(line);
  if (r === "none") return send(token, [{ type: "text", text: NOT_LINKED, quickReply: quick(st) }]);
  await send(token, [{ type: "text", text: on ? ON_TEXT : offText(st), quickReply: quick(st) }]);
}
async function articles(line: string, on: boolean, token: string) {
  await rpc("line_articles_set", { p_line: line, p_on: on });
  const st = await state(line);
  await send(token, [{ type: "text", text: on ? ART_ON : ART_OFF, quickReply: quick(st) }]);
}
async function allOff(line: string, token: string) {
  await rpc("line_articles_set", { p_line: line, p_on: false });
  await rpc("line_daily_by_line", { p_line: line, p_on: false });
  const st = await state(line);
  await send(token, [{ type: "text", quickReply: quick(st),
    text: "火曜と金曜の記事の配信" + (st.daily === "none" ? "" : "と、毎朝の学習案内") + "を止めました。サットAIへの質問は、今までどおりこのトークで使えます。\nまた受け取るときは、下のボタンを押してください。" }]);
}
async function prefs(line: string, token: string) {
  const st = await state(line);
  await send(token, [{ type: "text", text: prefsText(st), quickReply: quick(st) }]);
}

// 月1回の無料勉強会（2026-12-17。scripts/events.py、supabase/events.sql）。「勉強会」で次の回に申し込み、毎月の案内も受け取る。
// 前日・当日・あとの案内は、非公開のリポジトリの ops/events/run.py がプッシュで送る。「勉強会停止」で取り消す
type EvSession = { id: string; title: string; when: string; url: string; starts: string; ends: string; lead: string };
async function nextEvent(): Promise<EvSession | null> {
  try {
    const d = await (await fetch(SITE + "events/feed.json", { signal: AbortSignal.timeout(10_000) })).json();
    const now = Date.now();
    return (d.sessions || []).find((s: EvSession) => Date.parse(s.ends) > now) || null;
  } catch (e) { console.error("events feed", String(e)); return null; }
}
export function evJoinText(s: EvSession) {
  return ["無料勉強会に申し込みました。", "", s.when, s.title, "", s.lead, "", "会場（当日このページを開くと始まります）", SITE + s.url + "?from=line-event", "",
    "前日と当日に、このトークでお知らせします。毎月の勉強会の案内も届きます。取り消すときは「勉強会停止」と送ってください。"].join("\n");
}
async function evJoin(line: string, token: string) {
  const s = await nextEvent();
  if (!s) return send(token, [{ type: "text", text: "次の勉強会の予定を、いま読み込めませんでした。少し時間をおいて、もう一度「勉強会」と送ってください。\n" + SITE + "events/" }]);
  await rpc("event_line_join", { p_line: line, p_session: s.id });
  await send(token, [{ type: "text", text: evJoinText(s), quickReply: quick(await state(line)) }]);
}
async function evLeave(line: string, token: string) {
  await rpc("event_line_leave", { p_line: line });
  await send(token, [{ type: "text", text: "勉強会の申し込みと、毎月の案内を取り消しました。また参加するときは「勉強会」と送ってください。", quickReply: quick(await state(line)) }]);
}

// ふだんの質問は、LINE の中でサットAIが答える（2026-12-16 佐藤さん「LINEユーザーはその時点で会員登録みたいなものだから、すぐにサットAIを使えるようにして」）。
// 答えは Edge Function ai-chat が作る（本文に LINE_CHANNEL_SECRET の HMAC を付けて渡す。回数は supabase/ai_line.sql）。
// サイトとつないでいない友だちは、無料で ai_settings.free_limit 回（3回）。つないだ人はサイトと同じ数え方（会員は1日60回）。
// 「はい」「了解」のような短い言葉には返さない。答えが出るまで、トーク画面に「入力中」を出す
export function aiLink(text: string): string {
  const t = text.normalize("NFKC").replace(/\s+/g, " ").trim();
  return SITE + "ai/?from=line-ai&q=" + encodeURIComponent(t.slice(0, 300));
}
// サットAIの答え（マークダウン）を、LINE のトークで読める文にする
export function lineText(d: { text: string; sources?: { n: number; title: string; url: string }[] }): string {
  let t = (d.text || "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\(([A-Za-z0-9][A-Za-z0-9_\-\/]*(?:\?[A-Za-z0-9=&_\-]*)?(?:#[A-Za-z0-9_\-\/]+)?)\)/g, (_m, name, path) => `${name}（${SITE}${path}）`)
    .replace(/\n{3,}/g, "\n\n").trim();
  const used = new Set([...t.matchAll(/\[(\d+)\]/g)].map((m) => +m[1]));
  const src = (d.sources || []).filter((s) => used.has(s.n)).slice(0, 5);
  if (src.length) t += "\n\n出典\n" + src.map((s) => `[${s.n}] ${s.title}\n${SITE}${s.url}`).join("\n");
  return t;
}
const PLAN_URL = SITE + "my/plan/?from=line-ai";
// 2026-12-18：サットAIの答えは、送り主をサットAIと S2D の印にする（非公開のリポジトリの ops/persona/README.md）
const SATAI = { name: "サットAI", iconUrl: SITE.replace(/\/?$/, "/") + "assets/brand/satai-icon.png" };
export function aiError(d: any, q: string): string {
  if (d.error === "quota") return d.linked === false || d.linked === undefined
    ? `LINE での無料の質問（${d.free_limit || 3}回）を使い切りました。\n会員プラン（月額1,480円・税込）なら、サットAIに1日60回まで聞けます。会員になったら、学習ページの「記録と設定」で LINE とつなぐと、ここでそのまま使えます。\n${PLAN_URL}`
    : `無料の質問（${d.free_limit || 3}回）を使い切りました。\n会員プラン（月額1,480円・税込）なら、サットAIに1日60回まで聞けます。\n${PLAN_URL}`;
  if (d.error === "daily") return "今日の質問の回数（60回）を使い切りました。明日またお送りください。";
  if (d.error === "busy") return "前の質問に答えているところです。答えが届いてから、次の質問を送ってください。";
  if (d.error === "length") return "質問は2000文字までで送ってください。";
  return "いま答えを作れませんでした。少し時間をおいてもう一度送るか、サイトのサットAIでお試しください。\n" + aiLink(q);
}
async function relaySig(raw: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(Deno.env.get("LINE_CHANNEL_SECRET") || ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("ai-chat:" + raw)));
  return btoa(String.fromCharCode(...mac));
}
async function lineApi(path: string, body: unknown) {
  return fetch("https://api.line.me/v2/bot/" + path, {
    method: "POST", headers: { Authorization: "Bearer " + Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN"), "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}
async function askAI(token: string, line: string, text: string) {
  const q = text.normalize("NFKC").trim();
  if (q.replace(/\s/g, "").length < 4) return;
  lineApi("chat/loading/start", { chatId: line, loadingSeconds: 60 }).catch(() => {});
  let d: any;
  try {
    const raw = JSON.stringify({ q: q.slice(0, 2000), line_user: line });
    const r = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/ai-chat", {
      method: "POST", headers: { "Content-Type": "application/json", "x-s2d-line": await relaySig(raw) }, body: raw, signal: AbortSignal.timeout(120_000),
    });
    d = await r.json();
  } catch (e) { console.error("ai-chat", String(e)); d = { error: "api" }; }
  let out = d.error ? aiError(d, q) : lineText(d);
  if (!d.error && d.linked === false && typeof d.free_left === "number") {
    out += d.free_left > 0
      ? `\n\n（LINE での無料の質問は、あと${d.free_left}回です。会員の方は、学習ページの「記録と設定」で LINE とつなぐと1日60回まで聞けます）`
      : `\n\n（LINE での無料の質問は、これで終わりです。続けて聞くには会員プランへ ${PLAN_URL} ）`;
  }
  const messages = [{ type: "text", text: out.slice(0, 4900), sender: SATAI }];
  // 答えに時間がかかって返信の期限が切れたときだけ、プッシュで送る
  const r = await lineApi("message/reply", { replyToken: token, messages });
  if (!r.ok) {
    console.error("LINE reply", r.status, await r.text());
    const p = await lineApi("message/push", { to: line, messages });
    if (!p.ok) console.error("LINE push", p.status, await p.text());
  }
}

type Ev = { type: string; replyToken?: string; source?: { userId?: string }; message?: { type: string; text?: string }; postback?: { data?: string } };
async function handle(e: Ev) {
  const line = e.source?.userId || "", token = e.replyToken || "";
  if (e.type === "follow" && line) await rpc("line_seen", { p_line: line }).catch((err) => console.error("line_seen", String(err)));
  if (e.type === "follow" && token) return send(token, [{ type: "text", text: WELCOME }, BUTTONS]);
  if (e.type === "unfollow" && line) return rpc("line_unfollow", { p_line: line });
  if (!line || !token) return;
  await rpc("line_seen", { p_line: line }).catch((err) => console.error("line_seen", String(err)));   // 記事の配信の相手として覚える
  if (e.type === "postback") {
    const d = e.postback?.data || "";
    if (d === "daily=on" || d === "daily=off") return daily(line, d === "daily=on", token);
    if (d === "articles=on" || d === "articles=off") return articles(line, d === "articles=on", token);
    if (d === "prefs=show") return prefs(line, token);
    return;
  }
  if (e.type !== "message" || e.message?.type !== "text") return;
  const it = intent(e.message.text || "");
  if (!it) return askAI(token, line, e.message.text || "");
  if (it.kind === "link") {
    const r = await rpc("line_link_by_code", { p_code: it.code, p_line: line });
    return send(token, [{ type: "text", quickReply: quick(await state(line)), text: r === "ok"
      ? "サイトの学習ページとつながりました。\n" + ON_TEXT
      : "コードが違うか、期限（30分）が切れています。サイトの「記録と設定」で「LINE とつなぐ」をもう一度押し、新しいコードを送ってください。\n" + SETTINGS }]);
  }
  if (it.kind === "art-on" || it.kind === "art-off") return articles(line, it.kind === "art-on", token);
  if (it.kind === "all-off") return allOff(line, token);
  if (it.kind === "ev-join") return evJoin(line, token);
  if (it.kind === "ev-leave") return evLeave(line, token);
  if (it.kind === "prefs") return prefs(line, token);
  return daily(line, it.kind === "on", token);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const secret = Deno.env.get("LINE_CHANNEL_SECRET");
  const body = await req.text();
  if (!secret || !(await validSignature(body, req.headers.get("x-line-signature") || "", secret))) {
    return new Response("bad signature", { status: 401 });
  }
  let events: Ev[] = [];
  try { events = JSON.parse(body).events || []; } catch { return new Response("bad body", { status: 400 }); }
  // LINE の「検証」ボタンは events が空で来る。200 を返すだけ
  // サットAIの答えには10〜20秒かかるので、LINE にはすぐ 200 を返し、答えは裏で作って返す
  const work = Promise.all(events.map((e) => handle(e).catch((err) => console.error("line-webhook", e.type, String(err)))));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(work); else await work;
  return new Response("ok");
});
