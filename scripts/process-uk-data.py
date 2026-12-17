#!/usr/bin/env python3
"""Builds UK name popularity from ONS and NRS full lists (issue #289).

    python3 scripts/process-uk-data.py [--raw=data/uk-raw] [--summary=out.md]

Inputs, downloaded by .github/workflows/uk-name-data.yml:

    ons/babynames.xlsx           England and Wales, 1996-. Table_1 girls,
                                 Table_2 boys: Name, then "<year> Rank",
                                 "<year> Count" pairs; [x] = fewer than 3.
    nrs/**/*.csv                 Scotland: Year,Sex,Name,Number,Rank (full list)

Each year's counts are summed across England and Wales and Scotland, then
ranked within Bambino's own names (the same way the SSA data is ranked), and
written one record per line to data/uk/popularity.json. Years before ONS data
starts (Scotland alone, about 8% of UK births) are left out. Northern Ireland
(about 3%) isn't included yet. Names in the latest year's top 1000 that Bambino
doesn't have go to data/uk/missing-names.json.

Each nation's own top 100 for its last few years also goes to
data/uk/nations.json ("ew" England and Wales, "sco" Scotland), with the
official counts and ranks (every name, not just Bambino's), for the ranking
pages on the website. Same shape as data/au/states.json:

    {"ew": {"2025": {"F": [["Olivia", 1, 2834], ...], "M": [...]}}, ...}

Needs openpyxl (pip install openpyxl).
"""
import csv
import glob
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict

import openpyxl

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module

regional_json = import_module('process-au-data').regional_json

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def arg(key, default=None):
    for a in sys.argv[1:]:
        if a.startswith(f'--{key}='):
            return a.split('=', 1)[1]
    return default


def ons(raw):
    """Yields (country, year, name, sex, count)."""
    wb = openpyxl.load_workbook(os.path.join(raw, 'ons/babynames.xlsx'), read_only=True)
    for sheet, sex in (('Table_1', 'F'), ('Table_2', 'M')):
        header = None
        for row in wb[sheet].iter_rows(values_only=True):
            if header is None:
                if row and row[0] == 'Name':
                    header = row
                continue
            name = row[0]
            if not isinstance(name, str) or not name.strip():
                continue
            for i, col in enumerate(header):
                m = re.fullmatch(r'(\d{4}) Count', str(col or '').strip())
                if m and isinstance(row[i], (int, float)):
                    yield 'ew', int(m.group(1)), name.strip(), sex, int(row[i])
        if header is None:
            raise ValueError(f'No header row in ONS {sheet}')


def nrs(raw):
    """The newest full-list CSV anywhere under nrs/ (NRS renamed its files in
    2026, so find it by its columns rather than its name)."""
    found = []
    for path in glob.glob(os.path.join(raw, 'nrs/**/*.csv'), recursive=True):
        with open(path, newline='', encoding='utf-8-sig', errors='replace') as f:
            header = [h.strip().lower() for h in next(csv.reader(f), [])]
        if {'year', 'sex', 'name'} <= set(header) and ({'number'} & set(header) or {'count'} & set(header)):
            years = [int(y) for y in re.findall(r'(?:19|20)\d{2}', os.path.basename(path))]
            found.append((max(years or [0]), path))
    if not found:
        files = [os.path.relpath(p, raw) for p in glob.glob(os.path.join(raw, 'nrs/**/*'), recursive=True)]
        raise SystemExit(f'No NRS full-list CSV found under nrs/ (files: {files})')
    path = max(found)[1]
    print(f'NRS list: {os.path.relpath(path, raw)}')
    with open(path, newline='', encoding='utf-8-sig', errors='replace') as f:
        for r in csv.DictReader(f):
            r = {k.strip().lower(): v for k, v in r.items() if k}
            sex = {'boy': 'M', 'girl': 'F', 'male': 'M', 'female': 'F', 'm': 'M', 'f': 'F'}[r['sex'].strip().lower()]
            yield 'sco', int(r['year']), r['name'].strip(), sex, int(r.get('number') or r['count'])


def fold(s):
    return unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()


def main():
    raw = arg('raw', os.path.join(REPO, 'data/uk-raw'))
    names = json.load(open(os.path.join(REPO, 'data/names.json'), encoding='utf-8'))
    pool = {n['name'].lower(): n['name'] for n in names}

    counts = defaultdict(int)  # (year, sex, lower name) -> births
    spelled = {}
    countries = defaultdict(set)
    by_nation = defaultdict(lambda: defaultdict(int))  # (nation, year, sex) -> {lower name: births}
    for source in (ons, nrs):
        for country, year, name, sex, count in source(raw):
            by_nation[(country, year, sex)][name.lower()] += count
            key = name.lower()
            if key not in pool and fold(key) in pool:
                key = fold(key)
            counts[(year, sex, key)] += count
            spelled.setdefault(key, name)
            countries[year].add(country)

    years = sorted(y for y in countries if 'ew' in countries[y])
    by_year_sex = defaultdict(list)
    for (y, s, k), c in counts.items():
        by_year_sex[(y, s)].append((k, c))

    records = []
    for year in years:
        for sex in ('M', 'F'):
            entries = sorted(
                ((pool[k], c) for k, c in by_year_sex[(year, sex)] if k in pool),
                key=lambda e: (-e[1], e[0]),
            )
            for rank, (name, count) in enumerate(entries, 1):
                records.append({'name': name, 'gender': sex, 'year': year, 'rank': rank, 'count': count})

    out_dir = os.path.join(REPO, 'data/uk')
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'popularity.json'), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in records) + '\n]\n')

    with open(os.path.join(out_dir, 'nations.json'), 'w', encoding='utf-8') as f:
        f.write(regional_json(by_nation, lambda k: pool.get(k) or spelled.get(k) or k.title()))

    latest = years[-1]
    missing = []
    for sex in ('F', 'M'):
        top = sorted(by_year_sex[(latest, sex)], key=lambda e: -e[1])[:1000]
        missing += [{'name': spelled[k], 'gender': sex, 'count': c} for k, c in top if k not in pool]
    with open(os.path.join(out_dir, 'missing-names.json'), 'w', encoding='utf-8') as f:
        json.dump(missing, f, indent=1, ensure_ascii=False)
        f.write('\n')

    def label(c):
        return {'ew': 'England and Wales', 'sco': 'Scotland'}[c]

    spans = []
    for y in years:
        cs = countries[y]
        if spans and spans[-1][2] == cs and spans[-1][1] == y - 1:
            spans[-1][1] = y
        else:
            spans.append([y, y, cs])
    lines = [
        f'UK popularity: {years[0]}-{latest}, {len(records):,} records '
        f'({len({r["name"] for r in records}):,} Bambino names).',
        '',
        'Coverage: ' + '; '.join(f'{a}-{b} ' + ' + '.join(label(c) for c in sorted(cs)) for a, b, cs in spans),
        '',
    ]
    for sex, word in (('F', 'girls'), ('M', 'boys')):
        top = [r['name'] for r in records if r['year'] == latest and r['gender'] == sex][:10]
        lines.append(f'- {latest} top {word}: {", ".join(top)}')
    for sex, word in (('F', 'Girls'), ('M', 'Boys')):
        gone = [m['name'] for m in missing if m['gender'] == sex]
        lines.append(f'- {word}: {len(gone)} of the {latest} top 1000 missing from Bambino (most given first: {", ".join(gone[:25])})')
    md = '\n'.join(lines)
    print(md)
    if arg('summary'):
        open(arg('summary'), 'w', encoding='utf-8').write(md + '\n')


if __name__ == '__main__':
    main()
