"""Generate name pronunciation clips with Kokoro (#764).

  python3 scripts/name-audio/generate.py --model DIR --out DIR [--manifest FILE]
      [--shard I --shards N] [--workers W] [--limit K]

For every name in data/names.json and every voice below, writes
OUT/<voice>/<slug>.m4a and OUT/manifest-<shard>.json ({"<voice>/<slug>": key}).
A clip is skipped when --manifest (the published manifest) already has the
same key, so only new names and changed pronunciations are generated.

Pronunciation: data/name-audio/pronunciations.json (IPA overrides, built by
build-pronunciations.py) wins; otherwise espeak phonemizes the display name.
The slug rule must match nameAudioSlug() in lib/name-audio.ts.
"""
import argparse, hashlib, json, os, subprocess, sys, tempfile, unicodedata
from multiprocessing import Pool

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VOICES = [  # (folder, kokoro voice, espeak language)
    ("us-female", "af_heart", "en-us"),
    ("us-male", "am_michael", "en-us"),
    ("uk-female", "bf_emma", "en-gb"),
    ("uk-male", "bm_george", "en-gb"),
]
SPEED = 0.9
# Bump when the model, encoder settings or trimming change, to regenerate everything.
RENDER_VERSION = "kokoro-v1.0|aac40k-mono|trim60ms|1"


def slug(name):
    """Plain spelling, accents folded, lower case; anything outside [a-z0-9-] becomes _<hex>."""
    s = unicodedata.normalize("NFD", name)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return "".join(c if ("a" <= c <= "z" or "0" <= c <= "9" or c == "-") else "_%x" % ord(c) for c in s)


def jobs(names, overrides, tokenizer):
    seen = set()
    for x in names:
        s = slug(x["name"])
        if s in seen:
            continue
        seen.add(s)
        o = overrides.get(x["name"])
        for folder, voice, lang in VOICES:
            ph = (o["us"] if lang == "en-us" else o["gb"]) if o else tokenizer.phonemize(x.get("displayName") or x["name"], lang)
            key = hashlib.sha1(f"{RENDER_VERSION}|{voice}|{lang}|{SPEED}|{ph}".encode()).hexdigest()[:16]
            yield f"{folder}/{s}", voice, lang, ph, key


_k = None


def _init(model_dir):
    global _k
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    so = ort.SessionOptions()
    so.intra_op_num_threads = 1
    so.inter_op_num_threads = 1
    sess = ort.InferenceSession(f"{model_dir}/kokoro-v1.0.onnx", so, providers=["CPUExecutionProvider"])
    _k = Kokoro.from_session(sess, f"{model_dir}/voices-v1.0.bin")


def _render(args):
    import numpy as np
    import soundfile as sf
    rel, voice, lang, ph, key, out = args
    a, sr = _k.create(ph, voice=voice, speed=SPEED, lang=lang, is_phonemes=True)
    idx = np.where(np.abs(a) > 0.01)[0]
    if len(idx):
        pad = int(sr * 0.06)
        a = a[max(0, idx[0] - pad): idx[-1] + pad]
    dst = os.path.join(out, rel + ".m4a")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        sf.write(tmp.name, a, sr)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-ac", "1", "-c:a", "aac",
                        "-b:a", "40k", "-movflags", "+faststart", dst + ".part.m4a"], check=True)
    os.replace(dst + ".part.m4a", dst)
    return rel, key


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--model", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--manifest")
    p.add_argument("--shard", type=int, default=0)
    p.add_argument("--shards", type=int, default=1)
    p.add_argument("--workers", type=int, default=os.cpu_count() or 1)
    p.add_argument("--limit", type=int)
    a = p.parse_args()

    from kokoro_onnx.tokenizer import Tokenizer
    names = json.load(open(os.path.join(ROOT, "data/names.json")))
    overrides = json.load(open(os.path.join(ROOT, "data/name-audio/pronunciations.json")))
    published = json.load(open(a.manifest)) if a.manifest and os.path.exists(a.manifest) else {}

    all_jobs = list(jobs(names, overrides, Tokenizer()))
    mine = [j for i, j in enumerate(all_jobs) if i % a.shards == a.shard]
    todo = [j for j in mine if published.get(j[0]) != j[4]][: a.limit]
    print(f"shard {a.shard}/{a.shards}: {len(mine)} clips, {len(todo)} to render", flush=True)

    done = {}
    if todo:
        with Pool(a.workers, initializer=_init, initargs=(a.model,)) as pool:
            for n, (rel, key) in enumerate(pool.imap_unordered(_render, [j + (a.out,) for j in todo], chunksize=8), 1):
                done[rel] = key
                if n % 500 == 0:
                    print(f"  {n}/{len(todo)}", flush=True)
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, f"manifest-{a.shard}.json"), "w") as f:
        json.dump(done, f)
    # The full expected set, so the publish step can drop clips for removed names.
    with open(os.path.join(a.out, f"expected-{a.shard}.json"), "w") as f:
        json.dump({j[0]: j[4] for j in mine}, f)


if __name__ == "__main__":
    sys.exit(main())
