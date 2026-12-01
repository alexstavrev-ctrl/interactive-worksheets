#!/usr/bin/env python3
"""Records the voice: one small sound file for every line in voice/lines.json.

The voice is Kokoro, a text-to-speech model that runs on this computer. Nothing is sent anywhere.
Every clip is then checked by speech recognizers (also on this computer): each listens to the clip and writes down
what it hears. A clip whose words do not match is made again a little slower or faster. A line that never comes
out right gets no clip, and the app reads that line with the device's own voice.

What counts as "heard right": the same words, or words that sound the same (Jon / John, every one / everyone), as
the voice model's own dictionary spells their sounds. "Troy" heard as "Try" or "sixty" as "sexy" is a miss.
A line of one or two words (a counted number) has no sentence to lean on, so the recorder keeps trying until every
recognizer hears it right, and settles for one of them only when no speed gets both.

One-time set-up (about 600 MB, kept OUTSIDE this repository):
    python3 -m venv ~/kokoro && ~/kokoro/bin/pip install kokoro-onnx sherpa-onnx
    # the model files, from the kokoro-onnx project's own release page:
    curl -L -o ~/kokoro/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -L -o ~/kokoro/voices-v1.0.bin  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
    # the recognizer (optional, but without it nothing checks the clips): a sherpa-onnx Parakeet model folder

Every time lines change:
    node tools/voice_lines.mjs
    ~/kokoro/bin/python tools/voice_build.py --kokoro ~/kokoro --parakeet <folder> [--whisper <folder> --whisper-name small.en]

    --all      record every line again (default: only lines with no clip yet)
    --prune    delete clips that no line uses any more
    --only     comma-separated line ids to record again
    --voice    try another voice (the voice of record is the one named in voice/lines.json)

Needs ffmpeg (for the .mp3 files)."""

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOICE_DIR = ROOT / "voice"
CLIPS = VOICE_DIR / "clips"

ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
        "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def num(n):
    n = int(n)
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (" " + ONES[n % 10] if n % 10 else "")
    if n < 1000:
        return ONES[n // 100] + " hundred" + (" " + num(n % 100) if n % 100 else "")
    return " ".join(ONES[int(c)] for c in str(n))


def clock(h, m):
    h, m = int(h), int(m)
    if m == 0:
        return num(h) + " oclock"
    return num(h) + " " + ("oh " + num(m) if m < 10 else num(m))


# words that sound the same count as the same word when a clip is checked
SAME = {"too": "to", "two": "to", "four": "for", "ate": "eight", "won": "one", "buy": "by", "bye": "by", "their": "there",
        "okay": "ok", "its": "it's", "hes": "he's", "shes": "she's", "lets": "let's", "thats": "that's", "oclock": "o'clock",
        "gonna": "going", "ones": "one's", "tens": "ten's", "fives": "five's", "alright": "all right", "pe": "p e"}


def words(text, clocks=False):
    """The words of a line, written one plain way, so what was meant and what was heard can be compared.
    clocks=True also reads "10.30" and "1030" as a clock time (a recognizer often writes "ten thirty" that way)."""
    t = text.lower().replace("’", "'")
    t = re.sub(r"\$\s?(\d+)(?:\.00)?(?!\d)", lambda m: " " + num(m.group(1)) + " dollars ", t)
    t = re.sub(r"(\d{1,2}):(\d{2})", lambda m: " " + clock(m.group(1), m.group(2)) + " ", t)
    if clocks:
        is_time = lambda h, m: 1 <= int(h) <= 12 and int(m) < 60
        t = re.sub(r"(?<!\d)(\d{1,2})\.(\d{2})(?!\d)", lambda m: " " + clock(m.group(1), m.group(2)) + " " if is_time(m.group(1), m.group(2)) else m.group(), t)
        t = re.sub(r"(?<!\d)(\d{1,2})(\d{2})(?!\d)", lambda m: " " + clock(m.group(1), m.group(2)) + " " if is_time(m.group(1), m.group(2)) else m.group(), t)
    t = re.sub(r"(\d+)s\b", lambda m: num(m.group(1)) + "s", t)
    t = re.sub(r"\d+", lambda m: " " + num(m.group()) + " ", t)
    t = t.replace("p.e.", "p e").replace("-", " ").replace("+", " plus ").replace("=", " equals ")
    t = re.sub(r"o'\s?clock", "oclock", t)
    t = re.sub(r"[^a-z' ]", " ", t)
    out = []
    for w in t.split():
        w = w.strip("'")
        w = re.sub(r"'s$", "s", w).replace("'", "")
        if not w:
            continue
        out.extend(SAME.get(w, w).replace("'", "").split())
    return out


def distance(a, b, same=None):
    """How many words must be changed, added or dropped to turn list a into list b.
    The same letters split another way are the same words to the ear ("every one" / "everyone"), and so are two
    words that same(x, y) says sound alike (Jon / John)."""
    if "".join(a) == "".join(b):
        return 0
    eq = (lambda x, y: x == y or same(x, y)) if same else (lambda x, y: x == y)
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (not eq(x, y))))
        prev = cur
    return prev[-1]


def sounds_same(tts):
    """A test for two words that sound the same, by the voice model's own pronouncing dictionary."""
    cache = {}

    def sound(word):
        if word not in cache:
            try:
                cache[word] = re.sub(r"[^\w]|[ˈˌ]", "", tts.tokenizer.phonemize(word, "en-us"), flags=re.UNICODE)
            except Exception:
                cache[word] = "?" + word
        return cache[word]
    return lambda x, y: sound(x) == sound(y)


# The voice model learned English from sound letters of its own (one letter for each gliding vowel, no length mark).
# The library hands it plain dictionary letters instead, and the words come out blurred: "five" with a hiss at the
# end, "three" with an extra "a", "Troy" as "Try". Rewriting the letters the way the model learned them fixes that.
TRAINED = [("ɜːɹ", "ɜɹ"), ("ɜː", "ɜɹ"), ("aɪ", "I"), ("aʊ", "W"), ("dʒ", "ʤ"), ("eɪ", "A"), ("tʃ", "ʧ"), ("ɔɪ", "Y"),
           ("oʊ", "O"), ("ɪə", "iə"), ("ɚ", "əɹ"), ("ɐ", "ə"), ("ː", "")]


def phonemes(tts, say):
    """The sounds of a line, in the letters the voice model was trained on. A "t" at the end of a word is kept a
    clear t: left alone, "It is" comes out with a soft tap and is heard as "Ear is"."""
    p = tts.tokenizer.phonemize(say, "en-us")
    p = re.sub(r"ɾ(?=\s)", "t", p)
    for old, new in TRAINED:
        p = p.replace(old, new)
    return "".join(c for c in p if c in tts.tokenizer.vocab)


def trim(x, sr):
    """Cut the silence before and after the words, then fade the two ends so there is no click."""
    import numpy as np
    x = np.asarray(x, dtype=np.float32).reshape(-1)
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    if peak <= 0:
        return x
    loud = np.nonzero(np.abs(x) > max(0.012, peak * 0.02))[0]
    a = max(0, int(loud[0]) - int(sr * 0.03))
    b = min(len(x), int(loud[-1]) + int(sr * 0.12))
    x = x[a:b].copy()
    active = x[np.abs(x) > 0.02]
    rms = float(np.sqrt(np.mean(active ** 2))) if len(active) else 0.0
    if rms > 0:
        gain = min(0.115 / rms, 0.92 / float(np.max(np.abs(x))), 3.0)       # the same loudness for every clip
        x *= gain
    fi, fo = int(sr * 0.006), int(sr * 0.03)
    x[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)
    x[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)
    return x


RECIPE = 2      # the way a clip is made (the sounds given to the model, the trim, the loudness). Raise it and every clip is recorded again.


def write_mp3(path, x, sr):
    import numpy as np
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    path.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
           "-ar", "44100", "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "64k", "-map_metadata", "-1", "-id3v2_version", "0", "-write_xing", "0", str(path)]
    subprocess.run(cmd, input=pcm, check=True)


class Checker:
    """Listens to a clip and writes down the words (one or two recognizers; a clip passes when one of them hears it right)."""

    def __init__(self, parakeet, whisper, whisper_name):
        self.recs = []
        if not (parakeet or whisper):
            return
        import sherpa_onnx
        if parakeet:
            d = str(parakeet)
            self.recs.append(("parakeet", sherpa_onnx.OfflineRecognizer.from_transducer(
                encoder=d + "/encoder.int8.onnx", decoder=d + "/decoder.int8.onnx", joiner=d + "/joiner.int8.onnx",
                tokens=d + "/tokens.txt", num_threads=4, model_type="nemo_transducer")))
        if whisper:
            d = str(whisper)
            self.recs.append(("whisper", sherpa_onnx.OfflineRecognizer.from_whisper(
                encoder=f"{d}/{whisper_name}-encoder.int8.onnx", decoder=f"{d}/{whisper_name}-decoder.int8.onnx",
                tokens=f"{d}/{whisper_name}-tokens.txt", num_threads=4)))

    def __bool__(self):
        return bool(self.recs)

    def hear(self, x, sr, enough=None):
        """What each recognizer hears. With enough(text), stop at the first recognizer whose text satisfies it."""
        import numpy as np
        pad = np.zeros(int(sr * 0.25), dtype=np.float32)          # recognizers like a little silence around the words
        y = np.concatenate([pad, x, pad])
        out = []
        for name, rec in self.recs:
            s = rec.create_stream()
            s.accept_waveform(sr, y)
            rec.decode_stream(s)
            out.append((name, s.result.text.strip()))
            if enough and enough(out[-1][1]):
                break
        return out


def main():
    ap = argparse.ArgumentParser(description="Record the voice clips for voice/lines.json with Kokoro (runs on this computer).")
    ap.add_argument("--kokoro", default=os.environ.get("KOKORO_DIR", ""), help="folder with kokoro-v1.0.onnx and voices-v1.0.bin")
    ap.add_argument("--parakeet", default="", help="sherpa-onnx Parakeet model folder (the clip checker)")
    ap.add_argument("--whisper", default="", help="sherpa-onnx Whisper model folder (a second clip checker)")
    ap.add_argument("--whisper-name", default="small.en")
    ap.add_argument("--speeds", default="", help="speeds to try, in order (default: the speed in lines.json, then nearby speeds)")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--prune", action="store_true")
    ap.add_argument("--only", default="")
    ap.add_argument("--voice", default="", help="another voice, for a trial (the voice of record is in voice/lines.json)")
    args = ap.parse_args()

    spec = json.loads((VOICE_DIR / "lines.json").read_text(encoding="utf-8"))
    lines, voice, speed = spec["lines"], args.voice or spec.get("voice", "af_heart"), float(spec.get("speed", 0.9))
    speeds = [float(s) for s in args.speeds.split(",")] if args.speeds else [speed, speed + 0.03, speed - 0.03, speed + 0.07, speed - 0.06, 1.0]
    clips_file = VOICE_DIR / "clips.json"
    old = json.loads(clips_file.read_text(encoding="utf-8")) if clips_file.exists() else {}
    clips = dict(old.get("clips", {}))
    report_file = VOICE_DIR / "report.json"
    report = json.loads(report_file.read_text(encoding="utf-8")) if report_file.exists() else {}
    made = dict(report.get("clips", {}))
    ids = {l["id"] for l in lines}
    only = {s for s in args.only.split(",") if s}

    def done(l):
        """This line needs no recording: its clip was made by this voice in today's way (or the voice never got it right)."""
        e = made.get(l["id"]) or {}
        if e.get("voice") != voice or e.get("recipe") != RECIPE:
            return False
        has = (CLIPS / (l["id"] + ".mp3")).exists() and l["id"] in clips
        return has if e.get("result") != "no clip" else not has

    todo = [l for l in lines if (args.all or l["id"] in only or not done(l))]
    if only:
        todo = [l for l in todo if l["id"] in only]
    print(f"{len(lines)} lines, {len(todo)} to record (voice {voice}, speed {speed})")

    def save():
        """Write the list of clips and the report as they stand (also during a long run, so a run that is cut off loses nothing)."""
        kept = {i: clips[i] for i in sorted(clips) if (CLIPS / (i + ".mp3")).exists()}
        clips_file.write_text(json.dumps({"clips": kept, "dir": "voice/clips/", "ext": ".mp3", "voice": voice, "speed": speed}, separators=(",", ":")) + "\n", encoding="utf-8")
        rep = {i: made[i] for i in sorted(made) if i in ids}
        none = [l for l in lines if l["id"] not in kept]
        listen = [e["say"] for i, e in rep.items() if i in kept and e.get("result") != "ok"]
        report_file.write_text(json.dumps({"voice": voice, "speed": speed, "lines": len(lines), "with_clip": len(kept), "no_clip": [l["text"] for l in none],
                                           "listen_to_these": listen, "clips": rep}, indent=1) + "\n", encoding="utf-8")
        return kept, none, listen

    if todo:
        if not args.kokoro:
            sys.exit("say where the model is: --kokoro <folder with kokoro-v1.0.onnx and voices-v1.0.bin>")
        from kokoro_onnx import Kokoro
        t0 = time.perf_counter()
        tts = Kokoro(str(Path(args.kokoro) / "kokoro-v1.0.onnx"), str(Path(args.kokoro) / "voices-v1.0.bin"))
        checker = Checker(args.parakeet, args.whisper, args.whisper_name)
        print(f"model ready in {time.perf_counter() - t0:.1f}s; clip checker: {'on (' + ', '.join(n for n, _ in checker.recs) + ')' if checker else 'OFF'}")
        same = sounds_same(tts)
        for n, line in enumerate(todo, 1):
            meant = words(line["say"])
            short = len(meant) <= 2                # a counted number: no sentence to lean on
            miss = lambda text: min(distance(meant, words(text), same), distance(meant, words(text, clocks=True), same))
            sounds = phonemes(tts, line["say"])
            best = None
            for sp in speeds:
                samples, sr = tts.create(sounds, voice=voice, speed=sp, lang="en-us", is_phonemes=True)
                x = trim(samples, sr)
                if not len(x):
                    continue
                # a sentence: the first recognizer that hears it right settles it. A short line: every recognizer listens.
                heard = checker.hear(x, sr, None if short else (lambda text: miss(text) == 0)) if checker else []
                d = [miss(h) for _, h in heard] or [0]
                cand = {"speed": round(sp, 2), "miss": min(d), "worst": max(d) if short else min(d),
                        "heard": {name: h for name, h in heard}, "x": x, "sr": sr}
                if best is None or (cand["miss"], cand["worst"]) < (best["miss"], best["worst"]):
                    best = cand
                if cand["worst"] == 0:
                    break
            path = CLIPS / (line["id"] + ".mp3")
            ok = best is not None and best["miss"] == 0
            sure = ok and best["worst"] == 0
            entry = {"say": line["say"], "voice": voice, "recipe": RECIPE, "speed": best["speed"] if best else None, "checked": bool(checker),
                     "result": "ok" if sure else "ok, heard right by one recognizer of two" if ok else "no clip"}
            if best and not sure:
                entry["heard"] = best["heard"]
            if ok:
                write_mp3(path, best["x"], best["sr"])
                clips[line["id"]] = round(len(best["x"]) / best["sr"], 2)
            else:
                clips.pop(line["id"], None)
                if path.exists():
                    path.unlink()
            made[line["id"]] = entry
            mark = "ok " if sure else "~  " if ok else "NO "
            print(f"{mark}{n:3d}/{len(todo)} {line['id']} @{entry['speed']} {line['say'][:70]}" + ("" if sure else f"   heard: {entry.get('heard')}"), flush=True)
            if n % 12 == 0:
                save()

    stale = [i for i in list(clips) if i not in ids]
    for p in sorted(CLIPS.glob("*.mp3")) if CLIPS.exists() else []:
        if p.stem not in ids:
            if args.prune:
                p.unlink()
            elif p.stem not in stale:
                stale.append(p.stem)
    if args.prune:
        for i in stale:
            clips.pop(i, None)
            made.pop(i, None)
    elif stale:
        print(f"{len(stale)} clip(s) belong to no line any more (run with --prune to delete them)")
    clips, none, listen = save()
    size = sum(p.stat().st_size for p in CLIPS.glob("*.mp3")) if CLIPS.exists() else 0
    secs = sum(clips.values())
    print(f"\n{len(clips)} of {len(lines)} lines have a clip ({secs:.0f} s of voice, {size / 1e6:.1f} MB). No clip: {len(none)}")
    for l in none:
        print("   no clip: " + l["text"])
    for t in listen:
        print("   worth a listen (one recognizer of two heard it right): " + t)


if __name__ == "__main__":
    main()
