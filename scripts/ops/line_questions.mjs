// LINE の1日1問に使う問題（無料の範囲だけ：第1〜2章のステップの問題と、10問力試し）を JSON で出す。
// 使い方：node scripts/ops/line_questions.mjs > /tmp/q.json（line_daily.py が呼ぶ）
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const chapters = {};
const ctx = { window: {}, document: { addEventListener(){}, readyState: "complete" },
  SDB: { S: n => `[${n}]`, $: () => null, esc: s => String(s), registerChapter: c => { chapters[c.id] = c; }, registerMock(){} } };
ctx.window.SDB = ctx.SDB;
vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, {filename: f});
run("course/course.js");
run("course/glossary.js");
const COURSE = ctx.window.COURSE;
for (const c of COURSE.chapters) if (!c.paid && c.file && fs.existsSync(path.join(root, "course", c.file))) run("course/" + c.file);
const plain = s => String(s || "").replace(/<[^>]+>/g, "").replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();
const out = [];
for (const c of Object.values(chapters)) {
  for (const s of c.steps || []) {
    const cks = s.checks || (s.check ? [s.check] : []);
    cks.forEach((q, k) => {
      if (!q.choices || q.choices.length < 2 || q.choices.filter(x => x.ok).length !== 1) return;
      out.push({ id: `${c.id}-${s.id}-${k}`, where: `第${c.no}章「${plain(c.title)}」`, link: `learn/#${c.id}/${s.id}`,
        q: plain(q.q), choices: q.choices.map(x => plain(x.t)), answer: q.choices.findIndex(x => x.ok),
        why: plain(q.choices.find(x => x.ok).why) });
    });
  }
}
for (const [i, q] of (ctx.window.QUIZ || []).entries()) {
  if (q.choices.filter(x => x.ok).length !== 1) continue;
  out.push({ id: `quiz-${i}`, where: "10問力試し", link: "learn/#quiz", q: plain(q.q), choices: q.choices.map(x => plain(x.t)),
    answer: q.choices.findIndex(x => x.ok), why: plain(q.choices.find(x => x.ok).why) });
}
process.stdout.write(JSON.stringify(out));
