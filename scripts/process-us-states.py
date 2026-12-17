#!/usr/bin/env python3
"""Builds US state top-100 lists from the SSA's state baby-name data.

The SSA publishes every name given to 5 or more babies per state, sex and year
in namesbystate.zip (ssa.gov/oact/babynames/state/namesbystate.zip). ssa.gov
refuses automated downloads, so a person downloads the zip and unzips it, then:

    python3 scripts/process-us-states.py --raw=<unzipped dir>

Each file in the zip (AK.TXT, STATE.AK.TXT, ...) has lines like
"AK,F,2025,Olivia,48". This writes data/us/states.json with each state's top
100 girl and boy names for its last few years, in the same shape as
data/au/states.json, for the state ranking pages on the website:

    {"ca": {"2025": {"F": [["Olivia", 1, 2201], ...], "M": [...]}, ...}, ...}

Each entry is [name, rank, count], ranked by count with ties sharing a rank.
The SSA doesn't publish state ranks in the data, so these are counted the same
way the SSA ranks its national and state top 100 lists on ssa.gov.
"""
import glob
import json
import os
import sys
from collections import defaultdict

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
KEEP_YEARS = 3  # the newest year, the one before it for moves, and one spare
TOP = 100


def arg(key, default=None):
    for a in sys.argv[1:]:
        if a.startswith(f'--{key}='):
            return a.split('=', 1)[1]
    return default


def read(raw):
    """Yields (state, year, sex, name, count) from every .txt file in raw."""
    files = sorted(glob.glob(os.path.join(raw, '**', '*.[tT][xX][tT]'), recursive=True))
    if not files:
        sys.exit(f'No .txt files in {raw}: unzip namesbystate.zip there first.')
    for path in files:
        with open(path, encoding='utf-8-sig') as f:
            for line in f:
                parts = line.strip().split(',')
                if len(parts) != 5:
                    continue
                state, sex, year, name, count = parts
                if sex not in ('F', 'M') or len(state) != 2:
                    continue
                yield state.lower(), year, sex, name, int(count)


def top_lists(by_key):
    """{state: {year: {sex: [[name, rank, count], ...]}}} for each state's last years."""
    out = defaultdict(dict)
    for state in sorted({s for s, _, _ in by_key}):
        years = sorted({y for s, y, _ in by_key if s == state}, key=int)[-KEEP_YEARS:]
        for year in years:
            out[state][year] = {}
            for sex in ('F', 'M'):
                entries = sorted(by_key.get((state, year, sex), {}).items(), key=lambda e: (-e[1], e[0]))
                rows, rank = [], 0
                for i, (name, count) in enumerate(entries, 1):
                    if not rows or count != rows[-1][2]:
                        rank = i
                    if rank > TOP:
                        break
                    rows.append([name, rank, count])
                out[state][year][sex] = rows
    return out


def main():
    raw = arg('raw')
    if not raw:
        sys.exit(__doc__)
    by_key = defaultdict(dict)  # (state, year, sex) -> {name: count}
    for state, year, sex, name, count in read(raw):
        by_key[(state, year, sex)][name] = count
    out = top_lists(by_key)
    if len(out) < 50:
        sys.exit(f'Only {len(out)} states found; expected 51 (50 states and DC).')

    out_dir = os.path.join(REPO, 'data', 'us')
    os.makedirs(out_dir, exist_ok=True)
    lines = []
    for state, by_year in out.items():
        body = ',\n'.join(f'  "{y}": ' + json.dumps(v, ensure_ascii=False) for y, v in sorted(by_year.items()))
        lines.append(f'"{state}": {{\n{body}\n}}')
    with open(os.path.join(out_dir, 'states.json'), 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')

    latest = max(max(by_year, key=int) for by_year in out.values())
    print(f'{len(out)} states, newest year {latest} -> data/us/states.json')
    for state in ('ca', 'tx', 'fl', 'ny'):
        if state in out and latest in out[state]:
            y = out[state][latest]
            print(f'  {state.upper()} {latest}: #1 {y["F"][0][0]} and {y["M"][0][0]}')


if __name__ == '__main__':
    main()
