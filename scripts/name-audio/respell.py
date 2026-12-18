"""Convert Bambino's dictionary-style respellings (e.g. 'ah-LEE-nah') to IPA for Kokoro."""
import re
V = [  # longest first; (token, stressed IPA, unstressed IPA)
 ("eye","aɪ","aɪ"),("igh","aɪ","aɪ"),("air","ɛɹ","ɛɹ"),("are","ɛɹ","ɛɹ"),("ear","ɪɹ","ɪɹ"),("eer","ɪɹ","ɪɹ"),
 ("oor","ʊɹ","ʊɹ"),("our","aʊɚ","aʊɚ"),("ore","ɔːɹ","ɔːɹ"),("or","ɔːɹ","ɔːɹ"),("ar","ɑːɹ","ɑːɹ"),
 ("er","ɝ","ɚ"),("ur","ɝ","ɚ"),("ir","ɝ","ɚ"),("ow","aʊ","aʊ"),("oy","ɔɪ","ɔɪ"),("oi","ɔɪ","ɔɪ"),
 ("aw","ɔː","ɔː"),("au","ɔː","ɔː"),("ay","eɪ","eɪ"),("ai","eɪ","eɪ"),("ey","eɪ","eɪ"),("ee","iː","i"),("ea","iː","i"),
 ("oo","uː","u"),("ew","uː","u"),("oh","oʊ","oʊ"),("oa","oʊ","oʊ"),("ah","ɑː","ə"),("eh","ɛ","ə"),("ih","ɪ","ɪ"),
 ("uh","ʌ","ə"),("ə","ə","ə"),
]
C = [("nk","ŋk"),("tch","tʃ"),("sch","sk"),("sh","ʃ"),("ch","tʃ"),("th","θ"),("dh","d"),("zh","ʒ"),("ng","ŋ"),("ph","f"),("wh","w"),
 ("kh","k"),("gh","ɡ"),("qu","kw"),("ck","k"),("j","dʒ"),("x","ks"),("c","k"),("q","k"),("g","ɡ"),("r","ɹ"),("y","j"),
 ("b","b"),("d","d"),("f","f"),("h","h"),("k","k"),("l","l"),("m","m"),("n","n"),("p","p"),("s","s"),("t","t"),("v","v"),("w","w"),("z","z")]
SINGLE = {"a":"æ","e":"ɛ","i":"ɪ","o":"ɑː","u":"ʌ"}
MAGIC = {"a":"eɪ","e":"iː","i":"aɪ","o":"oʊ","u":"uː","y":"aɪ"}

def clean(p):
    p = re.split(r"\s*(?:/|\bor\b|,|;)\s*", p)[0]
    p = re.sub(r"\(.*?\)", "", p).strip()
    return p

def syl_ipa(s, stressed, final_syl=False):
    low = s.lower(); out = []; i = 0; vowel_done = False
    while i < len(low):
        # silent-e pattern: vowel + consonant(s) + final e  (e.g. 'line', 'mone')
        m = re.match(r"([aeiouy])([bdfgklmnprstvz]|th|sh|ch)e$", low[i:])
        if m and not vowel_done:
            v = MAGIC[m.group(1)]
            out.append(("ˈ" if stressed else "") + v); vowel_done = True
            cons = m.group(2); i += len(m.group(0))
            for t, ipa in C:
                if cons == t: out.append(ipa); break
            continue
        if low[i:] == "ye" and not vowel_done:
            out.append(("ˈ" if stressed else "") + "aɪ"); vowel_done = True; i += 2; continue
        if re.match(r"wa[lk]", low[i:]) and not vowel_done:
            out.append("w" + ("ˈ" if stressed else "") + "ɔː"); vowel_done = True; i += 2; continue
        if low[i:] == "ce": out.append("s"); i += 2; continue
        if stressed and not vowel_done and low[i:] == "eh" and final_syl:
            out.append("ˈeɪ"); vowel_done = True; i += 2; continue
        hit = False
        for t, st, un in V:
            if low.startswith(t, i):
                out.append(("ˈ" if stressed and not vowel_done else "") + (st if stressed else un)); vowel_done = True
                i += len(t); hit = True; break
        if hit: continue
        ch = low[i]
        if ch in SINGLE:
            final = i == len(low) - 1
            if final and ch == "o": v = "oʊ"
            elif final and ch == "a": v = "ə" if not stressed else "ɑː"
            elif final and ch == "e": v = "" if vowel_done else "ɛ"
            elif final and ch == "i": v = "iː"
            elif final and ch == "u": v = "uː"
            elif not stressed and ch in "aou": v = "ə"
            elif not stressed and ch == "e": v = "ə"
            else: v = SINGLE[ch]
            if v:
                out.append(("ˈ" if stressed and not vowel_done else "") + v); vowel_done = True
            i += 1; continue
        if ch == "y" and not re.match(r"y[aeiou]", low[i:]) and (vowel_done or i > 0 or len(low) == 1):
            out.append(("ˈ" if stressed and not vowel_done else "") + ("aɪ" if not vowel_done else "i")); vowel_done = True; i += 1; continue
        for t, ipa in C:
            if low.startswith(t, i):
                if out and out[-1] == ipa: pass  # doubled consonant
                else: out.append(ipa)
                i += len(t); hit = True; break
        if not hit: i += 1
    return "".join(out)

def to_ipa(phonetic, lang="en-us"):
    p = clean(phonetic)
    if not p: return None
    sy = [s for s in re.split(r"[-\s]+", p) if s]
    caps = [s for s in sy if s.isupper() and len(s) > 0 and any(c.isalpha() for c in s)]
    one = len(sy) == 1
    parts = [syl_ipa(s, one or (s.isupper() and any(c.isalpha() for c in s)), k == len(sy) - 1) for k, s in enumerate(sy)]
    for k in range(len(parts) - 1):
        if parts[k].endswith(("ɚ", "ɝ")) and parts[k + 1].lstrip("ˈ")[:1] in "aeiouæɑɒɔəɛɜɪʊʌ":
            parts[k] += "ɹ"
    ipa = "".join(parts)
    if lang == "en-gb":
        ipa = ipa.replace("oʊ", "əʊ").replace("ɝ", "ɜː").replace("ɚ", "ə")
        VW = "ˈaeiouæɑɒɔəɛɜɪʊʌ"
        ipa = re.sub(r"ɛɹ(?![%s])" % VW, "eə", ipa)
        ipa = re.sub(r"(?<![aeɔ])ɪɹ(?![%s])" % VW, "ɪə", ipa)
        ipa = re.sub(r"ʊɹ(?![%s])" % VW, "ʊə", ipa)
        ipa = re.sub(r"ɹ(?![%s])" % VW, "", ipa)
    return ipa

def stressed_ambiguous(phonetic):
    """True when the stressed syllable's vowel is a bare letter (e.g. 'GOL'), which respellings use loosely."""
    p = clean(phonetic)
    sy = [x for x in re.split(r"[-\s]+", p) if x]
    st = [x for x in sy if x.isupper() and any(c.isalpha() for c in x)] or (sy if len(sy) == 1 else [])
    if not st: return True
    low = st[0].lower()
    if any(t in low for t, _, _ in V): return False
    if re.search(r"[aeiouy][bdfgklmnprstvz]e$|ye$", low): return False
    return True
