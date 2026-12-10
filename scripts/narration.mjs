// 章の本文から、音声解説の読み上げ文を作る（ステップごと）。
// 使い方：node scripts/narration.mjs ch01 > narration.json
// 出力：[{step, title, parts: [文, 文, ...]}]。文は「。」で区切り、長すぎる文は読点で分ける（合成音声は短い文のほうが自然に読む）
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const id = process.argv[2];
const file = process.argv[3] || path.join(root, "course", "chapters", id + ".js");
const chapters = {};
const ctx = {window: {}, document: {addEventListener(){}, readyState: "complete"},
  SDB: {S: () => "", $: () => null, esc: s => String(s), registerChapter: c => { chapters[c.id] = c; }, registerMock(){}}};
ctx.window.SDB = ctx.SDB;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(file, "utf8"), ctx);
const ch = chapters[id];
if (!ch) throw new Error("章が見つかりません: " + id);

const text = h => String(h || "")
  .replace(/<(li)[^>]*>/g, "。").replace(/<\/(p|li|h\d|dt|dd|tr)>/g, "。").replace(/<\/(td|th)>/g, "、")
  .replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/\[\d+\]/g, "").replace(/\s+/g, " ").replace(/、\s*。/g, "。").replace(/。\s*。+/g, "。").trim();
const split = t => t.split(/(?<=[。！？])/).map(s => s.trim()).filter(s => s && s !== "。")
  .flatMap(s => s.length <= 90 ? [s] : s.split(/(?<=、)/).reduce((a, x) => { if (a.length && (a[a.length - 1] + x).length <= 70) a[a.length - 1] += x; else a.push(x); return a; }, []));

const out = ch.steps.filter(s => !s.kind).map((s, i) => ({
  step: s.id, title: s.title,
  parts: [`ステップ${i + 1}。${s.title}。`, ...split(text(s.lead)), ...split(text(s.body))],
}));
process.stdout.write(JSON.stringify(out, null, 1) + "\n");
