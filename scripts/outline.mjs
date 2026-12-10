// 講座のデータ（course/）から、マイページや学習フローで使う軽い目次（outline）を作る。
// 章のファイルはそれぞれ80KB前後あるので、一覧の画面では全部を読み込まず、この目次だけを使う。
// 使い方：node scripts/outline.mjs > _site/assets/outline.js（build.py が呼ぶ）
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const chapters = {}, mocks = {};
const ctx = {
  window: {},
  document: { addEventListener(){}, readyState: "complete" },
  SDB: {
    S: n => `[${n}]`, $: () => null, esc: s => String(s),
    registerChapter: c => { chapters[c.id] = c; },
    registerMock: m => { mocks[m.id] = m; },
  },
};
ctx.window.SDB = ctx.SDB;
vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, {filename: f});
const has = f => fs.existsSync(path.join(root, f));
// 会員の章の原稿は公開リポジトリに置かないので、その目次は course/outline-paid.json（控え）から取る。
// 原稿が手元にあるとき（非公開のリポジトリから持ってきたとき）は --save-paid で控えを作り直す。
const CACHE = path.join(root, "course", "outline-paid.json");
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, "utf8")) : {};
run("course/course.js");
run("course/glossary.js");
const COURSE = ctx.window.COURSE;
for (const c of COURSE.chapters) {
  if (c.file && has("course/" + c.file)) run("course/" + c.file);
  for (const m of c.mocks || []) if (has("course/" + m)) run("course/" + m);
}

const plain = s => String(s || "").replace(/<[^>]+>/g, "").replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();
const out = {
  title: COURSE.title,
  subjects: COURSE.subjects,
  chapters: COURSE.chapters.map(meta => {
    const c = chapters[meta.id];
    const base = {id: meta.id, no: meta.no, title: meta.title, subject: meta.subject, kind: meta.kind || "chapter",
      sections: meta.sections, keywords: meta.keywords, paid: !!meta.paid, audio: !!meta.audio};
    if (meta.kind === "exam") return Object.assign(base, {mocks: (meta.mocks || []).map(f => {
      const id = path.basename(f, ".js"), m = mocks[id];
      if (!m) { if (!cache[id]) throw new Error("原稿も控えもない: " + id); return cache[id]; }
      return {id, title: m.title, minutes: m.minutes, count: m.questions.length};
    })});
    if (!c) return meta.file && cache[meta.id] ? Object.assign(base, cache[meta.id]) : base;
    return Object.assign(base, {
      skill: c.skill, storageKey: c.storageKey, testCount: c.test.length,
      steps: c.steps.map(s => ({id: s.id, title: s.title, min: s.min || 0, kind: s.kind || "read",
        lead: plain(s.lead).slice(0, 140),
        checks: (s.checks || (s.check ? [s.check] : [])).length})),
    });
  }),
  glossary: (ctx.window.GLOSSARY || []).map(g => ({term: g.term, ch: g.ch, step: g.step, summary: g.summary})),
  quizCount: (ctx.window.QUIZ || []).length,
};
if (process.argv.includes("--save-paid")) {
  const keep = {};
  out.chapters.forEach(c => {
    if (!c.paid) return;
    if (c.kind === "exam") c.mocks.forEach(m => { keep[m.id] = m; });
    else if (c.steps) keep[c.id] = {skill: c.skill, storageKey: c.storageKey, testCount: c.testCount, steps: c.steps};
  });
  fs.writeFileSync(CACHE, JSON.stringify(keep, null, 1) + "\n");
  process.stderr.write("控えを作り直した: " + Object.keys(keep).join(", ") + "\n");
}
process.stdout.write("// 自動で作る。手で直さない（scripts/outline.mjs）\nwindow.OUTLINE = " + JSON.stringify(out) + ";\n");
