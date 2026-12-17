"""Every **bold** name in explores.py must be on that Explore's own screen. Usage: check_words.py <folder of saved screen texts>"""
import pathlib, re, sys
from explores import E
FILE = {"inside-the-microphone": "microphones", "the-recording-angle": "stereo", "inside-the-lead": "leads", "delay-bench": "delay-effects"}
bad = 0
for s, e in E.items():
    t = re.sub(r"\s+", " ", (pathlib.Path(sys.argv[1]) / (FILE.get(s, s) + ".txt")).read_text()).lower()
    for _, l in e[9]:
        for b in re.findall(r"\*\*(.+?)\*\*", l):
            if b.lower() not in t: bad += 1; print(s, "NOT ON SCREEN:", b)
    if re.search(r"—|pupil|\bhall\b(?! )", str(e)) and s not in ("reverb-bench", "reverb-by-ear"): print(s, "word check")
print(len(E), "Explores,", bad, "names not found")
