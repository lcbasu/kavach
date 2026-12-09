"""Writes out/kavach.srt: the narrator's script, timed by its measured words, plus English
translations of the Hindi call and of Kavach's Hindi warning. Needs out/timeline.json and
out/diegetic.json (written by build.sh) and vo/words.json (whisper_check.py)."""
import json, re

script = json.load(open("script.json"))
lines = script["scenes"]
words = json.load(open("vo/words.json"))
T = json.load(open("out/timeline.json"))["T"]
dieg = json.load(open("out/diegetic.json"))
call = json.load(open("assets/audio/call.json"))
MAX = 6.5  # seconds on screen before a long sentence is split at a comma

def sentences(text):
    parts = re.findall(r"[^.!?]+[.!?]+[\"”’]?|[^.!?]+$", text)
    out = []
    for p in (p.strip() for p in parts if p.strip()):
        out.append(p)
    return out

cues = []
for ln in lines:
    w = words[ln["id"]]; t0 = T[ln["id"]]["voice"]
    sents = sentences(ln["line"]); n = sum(len(s.split()) for s in sents); k = 0
    for s in sents:
        a = round(k / n * len(w)); k += len(s.split()); b = max(a + 1, round(k / n * len(w)))
        seg = w[a:b]
        start, end = t0 + seg[0][1], t0 + seg[-1][2]
        if end - start > MAX and "," in s:
            head, tail = s.split(",", 1); m = max(1, round(len(head.split()) / len(s.split()) * len(seg)))
            cues.append([start, t0 + seg[m - 1][2], head + ","]); cues.append([t0 + seg[m][1], end, tail.strip()])
        else:
            cues.append([start, end, s])

calls = [d for d in dieg if "call-" in d["file"]]
for i, (d, c) in enumerate(zip(calls, call)):
    cues.append([d["t"], d["t"] + c["seconds"], ("[Caller, in Hindi] " if i == 0 else "") + c["en"]])
warn = next(d for d in dieg if "warn-" in d["file"])
cues.append([warn["t"], warn["t"] + warn.get("dur", 4.85), "[Kavach, in Hindi] Stop. This is a scam call. Hang up the phone now."])

cues.sort()
for i in range(len(cues) - 1):
    cues[i][1] = min(cues[i][1] + 0.25, cues[i + 1][0])  # linger a beat, never overlap

def wrap(s, width=42):
    """Two balanced lines for anything longer than one comfortable line."""
    if len(s) <= width: return s
    mid = len(s) // 2
    cut = min((i for i, ch in enumerate(s) if ch == " "), key=lambda i: abs(i - mid))
    return s[:cut] + "\n" + s[cut + 1:]

def ts(x):
    ms = round(x * 1000); return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"

with open("out/kavach.srt", "w") as f:
    for i, (a, b, s) in enumerate(cues, 1):
        f.write(f"{i}\n{ts(a)} --> {ts(b)}\n{wrap(s)}\n\n")
print(f"{len(cues)} cues")
