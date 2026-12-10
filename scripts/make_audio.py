"""章の音声解説（ステップごとの MP3）を作る。

声は旧サイト（eisei-kouza）の動画と同じ仕組み（Style-Bert-VITS2。video/voices.yaml の声、video/readings.yaml の読み替え）を使う。

使い方：
  SBV2_PY=<style-bert-vits2 の入った python> SBV2_MODELS=<モデルの置き場> \\
  python scripts/make_audio.py <章のid> <声の名前> <eisei-kouza のクローン> [原稿のファイル]

できるもの：assets/audio/<章のid>/<ステップのid>.mp3 と assets/audio/<章のid>/index.json（長さと声の表記）
会員の章（第3章以降）の音声は、公開リポジトリに置かない（原稿と同じ扱い）。

作る前の確かめ（声のモデルは要らない）：
  python scripts/make_audio.py --check <章のid> [eisei-kouza のクローン] [原稿のファイル]
  読み替えを当てたあとの台本に残る英字の言葉（読みが未登録のもの）を出す。読みを決めたら scripts/audio_readings.yaml に足す
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
SPEED = 1.1          # 動画と同じ話す速さ
GAP = 0.35           # 文と文のあいだ（秒）
GAP_TITLE = 0.8      # ステップの題名のあと（秒）


def readings(ek):
    """講座だけの読み替え（scripts/audio_readings.yaml）→ 旧サイトの表（video/readings.yaml）の順に当てる"""
    rows = []
    for f in (ROOT / "scripts" / "audio_readings.yaml", ek / "video" / "readings.yaml"):
        rows += table_rows((yaml.safe_load(f.read_text(encoding="utf-8")) or {}).get("readings", []) if f.exists() else [])
    return rows


def table_rows(table):
    part = []
    for r in table:
        if isinstance(r, dict) and "from" in r and "to" in r:
            part.append((str(r["from"]), str(r["to"]), bool(r.get("regex"))))
        elif isinstance(r, (list, tuple)) and len(r) >= 2:
            part.append((str(r[0]), str(r[1]), False))
    plain = sorted([x for x in part if not x[2]], key=lambda x: -len(x[0]))
    return [(re.compile(re.escape(a)), b) for a, b, _ in plain] + [(re.compile(a), b) for a, b, rx in part if rx]


def speakable(t, rows):
    for pat, rep in rows:
        t = pat.sub(rep, t)
    return t


def narration(ch, src=""):
    return json.loads(subprocess.run(["node", str(ROOT / "scripts" / "narration.mjs"), ch] + ([src] if src else []),
                                     capture_output=True, text=True, check=True).stdout)


def check(ch, ek, src=""):
    """読み替えを当てたあとの台本に残る英字の言葉を、出てくる回数とステップと一緒に出す"""
    rows = readings(ek)
    left = {}
    for s in narration(ch, src):
        for t in s["parts"]:
            for w in re.findall(r"[A-Za-z][A-Za-z0-9\-]*", speakable(t, rows)):
                left.setdefault(w, []).append(s["step"])
    if not ek.exists():
        print("（旧サイトのクローンを渡していないので、講座の表 scripts/audio_readings.yaml だけで確かめています）")
    if not left:
        print("読みが未登録の英字の言葉はありません")
    for w, steps in sorted(left.items(), key=lambda x: -len(x[1])):
        print(f"{w}\t{len(steps)}回\t{','.join(sorted(set(steps)))}")


def main():
    if sys.argv[1] == "--check":
        return check(sys.argv[2], Path(sys.argv[3]).resolve() if len(sys.argv) > 3 else Path("/nonexistent"),
                     sys.argv[4] if len(sys.argv) > 4 else "")
    ch, voice_name, ek = sys.argv[1], sys.argv[2], Path(sys.argv[3]).resolve()
    src = sys.argv[4] if len(sys.argv) > 4 else ""
    voices = {v["name"]: v for v in yaml.safe_load((ek / "video" / "voices.yaml").read_text(encoding="utf-8"))["voices"]}
    voice = voices[voice_name]
    rows = readings(ek)
    steps = narration(ch, src)
    out_dir = ROOT / "assets" / "audio" / ch
    out_dir.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="audio-"))
    only = set(os.environ.get("ONLY_STEPS", "").split(",")) - {""}

    jobs = []
    for s in steps:
        if only and s["step"] not in only:
            continue
        for k, t in enumerate(s["parts"]):
            jobs.append({"text": speakable(t, rows), "out": str(work / f"{s['step']}_{k:03d}.wav"), "speed": SPEED})
    (work / "jobs.json").write_text(json.dumps(jobs, ensure_ascii=False), encoding="utf-8")
    print(f"{len(jobs)} 文を合成します（声：{voice_name}）", flush=True)
    py = os.environ.get("SBV2_PY", sys.executable)
    subprocess.run([py, str(ek / "scripts" / "sbv2_tts.py"), "batch", voice_name, str(work / "jobs.json")], cwd=ek, check=True)

    index_path = out_dir / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {"steps": {}}
    index["voice"] = voice_name
    index["credit"] = voice.get("credit", voice_name)
    for s in steps:
        if only and s["step"] not in only:
            continue
        wavs = sorted(work.glob(f"{s['step']}_*.wav"))
        with wave.open(str(wavs[0])) as w:
            sr, ch_n, sw = w.getframerate(), w.getnchannels(), w.getsampwidth()
        frames = []
        for k, p in enumerate(wavs):
            with wave.open(str(p)) as w:
                frames.append(w.readframes(w.getnframes()))
            gap = GAP_TITLE if k == 0 else GAP
            frames.append(b"\x00" * int(sr * gap) * ch_n * sw)
        joined = work / f"{s['step']}.wav"
        with wave.open(str(joined), "wb") as w:
            w.setnchannels(ch_n); w.setsampwidth(sw); w.setframerate(sr)
            w.writeframes(b"".join(frames))
        mp3 = out_dir / f"{s['step']}.mp3"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(joined), "-ac", "1", "-ar", "44100",
                        "-codec:a", "libmp3lame", "-b:a", "64k", str(mp3)], check=True)
        with wave.open(str(joined)) as w:
            sec = round(w.getnframes() / w.getframerate())
        index["steps"][s["step"]] = sec
        print(f"  {mp3.relative_to(ROOT)}  {sec // 60}分{sec % 60}秒", flush=True)
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
