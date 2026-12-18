"""Build data/name-audio/pronunciations.json: IPA overrides for names whose default
(espeak) pronunciation disagrees with the name's `phonetic` respelling in data/names.json.

  python3 scripts/name-audio/build-pronunciations.py data/names.json data/name-audio/pronunciations.json

Entries in data/name-audio/manual.json ({name: {us, gb}}) are hand fixes and always win.
"""
import sys, json, re, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from respell import to_ipa, stressed_ambiguous
from kokoro_onnx.tokenizer import Tokenizer
tok = Tokenizer()
names = json.load(open(sys.argv[1]))
VOW = "aeiouæɑɒɔəɛɜɝɚɪʊʌː"
CMAP = {"ð":"θ","ɾ":"t","ʔ":"t","ɡ":"g","ɐ":"ə","ᵻ":"ɪ","r":"ɹ"}
def norm(p):
    p = "".join(CMAP.get(c, c) for c in p)
    return p.replace("ˌ","")
def cons(p):
    p = norm(p).replace("ˈ","")
    p = p.replace("tʃ","C").replace("dʒ","J")
    return re.sub(r"[%s]" % VOW, "", p).replace("j","").replace("w","w")
VCLASS = [("aɪ","AI"),("aʊ","AU"),("ɔɪ","OI"),("eɪ","E"),("oʊ","O"),("əʊ","O"),("iː","I"),("uː","U"),("ɑː","A"),("ɔː","A"),("ɜː","R"),("ɝ","R"),("ɚ","R"),
          ("i","I"),("ɪ","I"),("ɛ","E"),("e","E"),("æ","AE"),("a","AE"),("ɑ","A"),("ɒ","A"),("ɔ","A"),("ʌ","A"),("o","O"),("u","U"),("ʊ","U"),("ə","SCHWA")]
def vowels(p):
    p = norm(p); out = []; i = 0; st = False
    while i < len(p):
        if p[i] == "ˈ": st = True; i += 1; continue
        for t, c in VCLASS:
            if p.startswith(t, i):
                out.append((c, st)); st = False; i += len(t); break
        else: i += 1
    return out
def stressed(v):
    for c, s in v:
        if s: return c
    return v[0][0] if v else None
def lev(a, b):
    d = list(range(len(b)+1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j]+1, d[j-1]+1, prev+(x != y))
    return d[-1]
out = {}; reasons = {"cons":0, "stress":0, "count":0}
for x in names:
    n = x["name"]; ph = x.get("phonetic") or ""
    r_us = to_ipa(ph, "en-us") if ph else None
    if not r_us: continue
    e_us = tok.phonemize(n, "en-us")
    why = None
    if lev(cons(e_us), cons(r_us)) > 0: why = "cons"
    else:
        ve, vr = vowels(e_us), vowels(r_us)
        if len(ve) != len(vr): why = "count"
        elif stressed(ve) != stressed(vr) and not {stressed(ve), stressed(vr)} <= {"A","SCHWA"}: why = "stress"
        elif [s for _, s in ve].index(True) != [s for _, s in vr].index(True) if any(s for _, s in ve) and any(s for _, s in vr) else False: why = "stress"
    if why == "stress" and stressed_ambiguous(ph): why = None
    if why:
        reasons[why] += 1
        out[n] = {"us": r_us, "gb": to_ipa(ph, "en-gb")}
manual_path = os.path.join(os.path.dirname(sys.argv[2]), "manual.json")
if os.path.exists(manual_path):
    out.update(json.load(open(manual_path)))
print(len(out), "overrides", reasons, file=sys.stderr)
with open(sys.argv[2], "w") as f:
    items = sorted(out.items())
    f.write("{\n" + ",\n".join("  %s: %s" % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False)) for k, v in items) + "\n}\n")
