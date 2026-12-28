#!/usr/bin/env python3
"""Builds Canadian name popularity from provincial lists (issue #696).

    python3 scripts/process-ca-data.py [--raw=data/ca-raw] [--summary=out.md]

Quebec, Ontario, Alberta and British Columbia (about 85% of births) publish
their lists as open data, and Statistics Canada publishes a national table.
.github/workflows/ca-name-data.yml downloads them into data/ca-raw/:

    qc/F-*.csv, qc/M-*.csv    PRENOMS,A_1980,...  counts, "<5" or "."   1980-
    on/F-*.csv, on/M-*.csv    Year,Name,Frequency (names given 5+)     1913-
    ab/all-*.xlsx             Rank,First Name,Frequency,Gender,Year    1980-
    bc/F-*.csv, bc/M-*.csv    NAME,1924,...,TOTAL (names given 5+)     1924-
    statcan/names.zip         table 17-10-0147, whole country, 5+      1991-

The app's popularity uses the national table from its first year, 1991
(issue #929). Before that the provincial counts are summed. Each year is
ranked within Bambino's own names (the same way the SSA data is ranked), and
written one record per line to data/ca/popularity.json:

    {"name": "Olivia", "gender": "F", "year": 2024, "rank": 1, "count": 1234}

A provincial year is only used when Quebec and Ontario (the two largest) and
at least one other province have it, so the provinces summed stay comparable
from year to year. Provincial years newer than the national table are left
out, so the newest years never switch source. Names in recent lists that Bambino doesn't have yet are
written to data/ca/missing-names.json, not added.

data/ca/provinces.json holds the top 100s the website's ranking pages show
(/names/ontario-baby-names/ and so on), for the last three years: every name,
in Bambino or not, as {place: {year: {sex: [[name, rank, count], ...]}}}. Each
province's list is its own published figures, and "canada" is Statistics
Canada's national table, which has no accents (issue #927).

Needs openpyxl (pip install openpyxl).
"""
import csv
import glob
import io
import json
import os
import re
import sys
import unicodedata
import zipfile
from collections import defaultdict

import openpyxl

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
REQUIRED = {'qc', 'on'}
NATIONAL = 'national'
FIRST_YEAR = 1980
# BC's open data stops at 2023, so its pages would be two years behind the others.
PLACES = {'qc': 'quebec', 'on': 'ontario', 'ab': 'alberta'}
TOP, TOP_YEARS = 100, 3


def arg(key, default=None):
    for a in sys.argv[1:]:
        if a.startswith(f'--{key}='):
            return a.split('=', 1)[1]
    return default


def clean_name(value):
    return re.sub(r'\s+', ' ', str(value)).strip()


def fold(name):
    return unicodedata.normalize('NFKD', name.lower()).encode('ascii', 'ignore').decode()


def read_csv(path):
    with open(path, newline='', encoding='utf-8-sig') as f:
        return list(csv.reader(f))


def sex_of(path):
    return os.path.basename(path)[0]


def wide(prov, pattern, year_re):
    """Quebec and BC: one row per name, one column per year."""

    def gen(raw):
        for path in sorted(glob.glob(os.path.join(raw, pattern))):
            rows = read_csv(path)
            years = [(i, int(m.group(1))) for i, h in enumerate(rows[0]) if (m := re.fullmatch(year_re, h.strip()))]
            if not years:
                raise ValueError(f'No year columns in {path}: {rows[0][:5]}')
            for r in rows[1:]:
                if not r or not r[0].strip():
                    continue
                for i, year in years:
                    v = r[i].strip() if i < len(r) else ''
                    if v.isdigit() and int(v) > 0:
                        yield prov, year, clean_name(r[0]), sex_of(path), int(v)

    return gen


qc = wide('qc', 'qc/[FM]-*.csv', r'A_(\d{4})')
bc = wide('bc', 'bc/[FM]-*.csv', r'(\d{4})')


def on(raw):
    for path in sorted(glob.glob(os.path.join(raw, 'on/[FM]-*.csv'))):
        rows = read_csv(path)
        for r in rows[1:]:
            if len(r) >= 3 and r[0].strip().isdigit() and r[2].strip().isdigit():
                yield 'on', int(r[0]), clean_name(r[1]), sex_of(path), int(r[2])


def ab(raw):
    for path in sorted(glob.glob(os.path.join(raw, 'ab/*.xlsx'))):
        ws = openpyxl.load_workbook(path, read_only=True).active
        cols = None
        for row in ws.iter_rows(values_only=True):
            if cols is None:
                header = [str(c or '').strip().lower() for c in row]
                if 'first name' in header:
                    cols = [header.index(h) for h in ('first name', 'frequency', 'gender', 'year')]
                continue
            name, count, gender, year = (row[i] if i < len(row) else None for i in cols)
            if not name or not isinstance(count, (int, float)) or not isinstance(year, (int, float)):
                continue
            sex = {'boy': 'M', 'girl': 'F'}.get(str(gender).strip().lower())
            if sex:
                yield 'ab', int(year), clean_name(name), sex, int(count)
        if cols is None:
            raise ValueError(f'No header row in {path}')


def statcan(raw):
    """Statistics Canada's national counts: (year, name, sex, births)."""
    with zipfile.ZipFile(os.path.join(raw, 'statcan/names.zip')) as z:
        # The zip also holds a small metadata file.
        table = next(n for n in z.namelist() if n.lower().endswith('.csv') and 'metadata' not in n.lower())
        with z.open(table) as f:
            rows = csv.reader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))
            header = [h.strip().lower() for h in next(rows)]

            def col(start):
                found = [i for i, h in enumerate(header) if h.startswith(start)]
                if len(found) != 1:
                    raise ValueError(f'Expected one {start!r} column in {header}')
                return found[0]

            date, geo, name, sex, indicator, value = map(
                col, ('ref_date', 'geo', 'first name', 'sex', 'indicator', 'value'))
            for r in rows:
                if r[geo].strip() != 'Canada' or r[indicator].strip().lower() != 'frequency' or not r[value].strip():
                    continue
                s = {'male': 'M', 'female': 'F', 'boy': 'M', 'girl': 'F'}.get(r[sex].strip().lower())
                if s is None:
                    raise ValueError(f'Unknown sex {r[sex]!r}')
                yield int(r[date][:4]), clean_name(r[name]), s, int(float(r[value]))


def top_names(counts, spelled):
    """[[name, rank, count], ...] for the top 100; equal counts share a rank."""
    out, rank, last = [], 0, None
    for i, (key, count) in enumerate(sorted(counts.items(), key=lambda e: (-e[1], e[0])), 1):
        if count != last:
            rank, last = i, count
        if rank > TOP:
            break
        out.append([spelled[key], rank, count])
    return out


def write_top_lists(by_place, spelled, out_dir):
    out = {}
    for place, by_year in sorted(by_place.items()):
        out[place] = {
            str(year): {sex: top_names(by_year[year][sex], spelled) for sex in 'FM'}
            for year in sorted(by_year)[-TOP_YEARS:]
        }
    with open(os.path.join(out_dir, 'provinces.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')


def main():
    raw = arg('raw', os.path.join(REPO, 'data/ca-raw'))
    names = json.load(open(os.path.join(REPO, 'data/names.json'), encoding='utf-8'))
    # Lists differ in case and in accents (Quebec and BC are upper case and
    # unaccented); match on folded lower case and keep Bambino's spelling.
    pool = {}
    for n in names:
        pool.setdefault(n['name'].lower(), n['name'])
        pool.setdefault(fold(n['name']), n['name'])

    counts = defaultdict(int)  # (year, sex, key) -> births
    spelled = {}
    provs_by_year = defaultdict(set)
    # place -> year -> sex -> name key -> births, for the website's top 100s
    by_place = defaultdict(lambda: defaultdict(lambda: defaultdict(lambda: defaultdict(int))))
    top_spelled = {}
    # The first year of the national table, where the app's counts switch to it.
    national = list(statcan(raw))
    national_from = min(year for year, *_ in national)

    def add(year, name, sex, count):
        key = name.lower()
        if key not in pool and fold(key) in pool:
            key = fold(key)
        counts[(year, sex, key)] += count
        spelled.setdefault(key, name.title() if name.isupper() else name)

    for source in (qc, on, ab, bc):
        for prov, year, name, sex, count in source(raw):
            if year < FIRST_YEAR:
                continue
            if year < national_from:
                add(year, name, sex, count)
                provs_by_year[year].add(prov)
            if prov not in PLACES:
                continue
            shown = name.title() if name.isupper() else name
            by_place[PLACES[prov]][year][sex][name.lower()] += count
            top_spelled.setdefault(name.lower(), pool.get(name.lower(), shown))

    for year, name, sex, count in national:
        add(year, name, sex, count)
        provs_by_year[year].add(NATIONAL)
        by_place['canada'][year][sex][name.lower()] += count
        top_spelled.setdefault(name.lower(), pool.get(name.lower(), name.title() if name.isupper() else name))
    for sex in 'FM':
        latest_national = max(by_place['canada'])
        if len(by_place['canada'][latest_national][sex]) < TOP:
            raise ValueError(f'Statistics Canada table has too few {sex} names for {latest_national}')

    years = sorted(y for y, p in provs_by_year.items() if NATIONAL in p or (REQUIRED <= p and len(p) >= 3))
    records = []
    for year in years:
        for sex in ('M', 'F'):
            totals = defaultdict(int)
            for (y, s, k), c in counts.items():
                if y == year and s == sex and k in pool:
                    totals[pool[k]] += c
            entries = sorted(totals.items(), key=lambda e: (-e[1], e[0]))
            for rank, (name, count) in enumerate(entries, 1):
                records.append({'name': name, 'gender': sex, 'year': year, 'rank': rank, 'count': count})

    out_dir = os.path.join(REPO, 'data/ca')
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'popularity.json'), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in records) + '\n]\n')

    write_top_lists(by_place, top_spelled, out_dir)

    latest = years[-1]
    lines = [
        f'Canadian popularity: {years[0]}-{latest}, {len(records):,} records '
        f'({len({r["name"] for r in records}):,} Bambino names).',
        '',
        'Sources per year: '
        + '; '.join(f'{a}-{b} {"+".join(sorted(s)).upper()}' for a, b, s in _spans(years, provs_by_year)),
        '',
    ]
    for sex, label in (('F', 'girls'), ('M', 'boys')):
        top = [r['name'] for r in records if r['year'] == latest and r['gender'] == sex][:10]
        lines.append(f'- {latest} top {label}: {", ".join(top)}')

    for sex, label in (('F', 'girls'), ('M', 'boys')):
        year = max(by_place['canada'])
        top = top_names(by_place['canada'][year][sex], top_spelled)[:10]
        lines.append(f'- Statistics Canada {year} top {label}: '
                     + ', '.join(f'{r} {n} ({c:,})' for n, r, c in top))

    # Names Bambino lacks, with their births over the last five published years.
    recent = defaultdict(int)
    for (y, s, k), c in counts.items():
        if y > latest - 5 and y in years and k not in pool:
            recent[(s, k)] += c
    missing = sorted(recent.items(), key=lambda e: -e[1])
    lines += [
        '',
        f'Names given 50+ times in {latest - 4}-{latest} that Bambino lacks '
        f'({sum(1 for _, c in missing if c >= 50)}): '
        + ', '.join(f'{spelled[k]} ({s})' for (s, k), c in missing if c >= 50),
    ]
    md = '\n'.join(lines)
    print(md)
    if arg('summary'):
        open(arg('summary'), 'w', encoding='utf-8').write(md + '\n')
    with open(os.path.join(out_dir, 'missing-names.json'), 'w', encoding='utf-8') as f:
        json.dump(
            [{'name': spelled[k], 'gender': s, 'births': c} for (s, k), c in missing if c >= 10],
            f,
            indent=1,
            ensure_ascii=False,
        )
        f.write('\n')


def _spans(years, provs_by_year):
    spans = []
    for y in years:
        s = provs_by_year[y]
        if spans and spans[-1][2] == s and spans[-1][1] == y - 1:
            spans[-1][1] = y
        else:
            spans.append([y, y, s])
    return spans


if __name__ == '__main__':
    main()
