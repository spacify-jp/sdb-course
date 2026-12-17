"""無料勉強会の台本（course/events/<話>.yaml）の音声を、スライドごとの MP3 にする（2026-12-17）。

声と仕組みは講座の音声解説と同じ（scripts/make_audio.py。Style-Bert-VITS2、声は阿井田茂、読み替えは scripts/audio_readings.yaml → 旧サイトの video/readings.yaml）。
ふだんは .github/workflows/event-audio.yml が、台本を足したり直したりしたプルリクエストで作って、そのブランチに載せる。

使い方：
  SBV2_PY=<style-bert-vits2 の入った python> python scripts/make_event_audio.py <話のid> <声の名前> <eisei-kouza のクローン>
  python scripts/make_event_audio.py --check <話のid> [eisei-kouza のクローン]   読みが未登録の英字の言葉を出す（声のモデルは要らない）
できるもの：assets/events/<話>/sNN.mp3 と index.json（{voice, credit, slides: {sNN: 秒}}）。scripts/events.py が秒を時刻表に使う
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

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_audio import GAP, GAP_TITLE, SPEED, readings, speakable  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def parts(talk):
    d = yaml.safe_load((ROOT / "course" / "events" / f"{talk}.yaml").read_text(encoding="utf-8"))
    out = []
    for i, s in enumerate(d["slides"]):
        sents = [x.strip() for x in re.split(r"(?<=。)", s["say"].strip()) if x.strip()]
        out.append({"id": f"s{i + 1:02d}", "parts": [s["h"] + "。"] + sents})
    return out


def check(talk, ek):
    rows, left = readings(ek), {}
    for s in parts(talk):
        for t in s["parts"]:
            for w in re.findall(r"[A-Za-z][A-Za-z0-9\-]*", speakable(t, rows)):
                left.setdefault(w, set()).add(s["id"])
    print("\n".join(f"{w}\t{','.join(sorted(v))}" for w, v in sorted(left.items())) or "読みが未登録の英字の言葉はありません")
    return 1 if left else 0


def main():
    if sys.argv[1] == "--check":
        sys.exit(check(sys.argv[2], Path(sys.argv[3]).resolve() if len(sys.argv) > 3 else Path("/nonexistent")))
    talk, voice_name, ek = sys.argv[1], sys.argv[2], Path(sys.argv[3]).resolve()
    voice = {v["name"]: v for v in yaml.safe_load((ek / "video" / "voices.yaml").read_text(encoding="utf-8"))["voices"]}[voice_name]
    rows = readings(ek)
    slides = parts(talk)
    out_dir = ROOT / "assets" / "events" / talk
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("s*.mp3"):
        old.unlink()
    work = Path(tempfile.mkdtemp(prefix="evaudio-"))
    jobs = [{"text": speakable(t, rows), "out": str(work / f"{s['id']}_{k:03d}.wav"), "speed": SPEED}
            for s in slides for k, t in enumerate(s["parts"])]
    (work / "jobs.json").write_text(json.dumps(jobs, ensure_ascii=False), encoding="utf-8")
    print(f"{len(jobs)} 文を合成します（声　{voice_name}）", flush=True)
    subprocess.run([os.environ.get("SBV2_PY", sys.executable), str(ek / "scripts" / "sbv2_tts.py"), "batch", voice_name, str(work / "jobs.json")],
                   cwd=ek, check=True)
    index = {"voice": voice_name, "credit": voice.get("credit", voice_name), "slides": {}}
    for s in slides:
        wavs = sorted(work.glob(f"{s['id']}_*.wav"))
        with wave.open(str(wavs[0])) as w:
            sr, chn, sw = w.getframerate(), w.getnchannels(), w.getsampwidth()
        frames = []
        for k, p in enumerate(wavs):
            with wave.open(str(p)) as w:
                frames.append(w.readframes(w.getnframes()))
            frames.append(b"\x00" * int(sr * (GAP_TITLE if k == 0 else GAP)) * chn * sw)
        joined = work / f"{s['id']}.wav"
        with wave.open(str(joined), "wb") as w:
            w.setnchannels(chn); w.setsampwidth(sw); w.setframerate(sr)
            w.writeframes(b"".join(frames))
        mp3 = out_dir / f"{s['id']}.mp3"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(joined), "-ac", "1", "-ar", "44100",
                        "-codec:a", "libmp3lame", "-b:a", "64k", str(mp3)], check=True)
        with wave.open(str(joined)) as w:
            index["slides"][s["id"]] = round(w.getnframes() / w.getframerate())
        print(f"  {mp3.relative_to(ROOT)}  {index['slides'][s['id']]}秒", flush=True)
    (out_dir / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
