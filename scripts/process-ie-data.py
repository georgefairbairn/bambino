#!/usr/bin/env python3
"""Builds Irish name popularity from the CSO's tables (issue #698).

    python3 scripts/process-ie-data.py [--raw=data/ie-raw] [--summary=out.md]

The CSO publishes every first name given 3 or more times a year, 1964 on, as
PxStat tables VSA50 (boys) and VSA60 (girls), CC BY 4.0. They are downloaded as
CSV into data/ie-raw/ by .github/workflows/ie-name-data.yml. Each row is one
statistic (the count, or the CSO's own rank) for one name and year; only the
counts are used.

Counts are ranked within Bambino's own names (as the SSA data is) and written
one record per line to data/ie/popularity.json:

    {"name": "Jack", "gender": "M", "year": 2024, "rank": 1, "count": 600}

Irish lists keep their fadas (Oisín, Éabha); matching folds accents, so Oisin
in the pool matches Oisín. Names given 10+ times in the last five years that
Bambino lacks go to data/ie/missing-names.json with their CSO spelling.
"""
import csv
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TABLES = {'VSA50': 'M', 'VSA60': 'F'}
TOP, TOP_YEARS = 100, 3


def arg(key, default=None):
    for a in sys.argv[1:]:
        if a.startswith(f'--{key}='):
            return a.split('=', 1)[1]
    return default


def fold(name):
    return unicodedata.normalize('NFKD', name.lower()).encode('ascii', 'ignore').decode()


def pick(header, *needles, exclude=()):
    # Needles in order of preference: 'statistic label' before 'statistic'.
    for n in needles:
        for i, h in enumerate(header):
            hl = h.lower()
            if n in hl and not any(x in hl for x in exclude):
                return i
    raise SystemExit(f'No column like {needles} in {header}')


def read_table(path, sex, labels):
    with open(path, newline='', encoding='utf-8-sig') as f:
        rows = list(csv.reader(f))
    header = rows[0]
    stat = pick(header, 'statistic label', 'statistic')
    year = pick(header, 'year', exclude=('tlist',))
    name = pick(header, 'names', 'name', exclude=('statistic',))
    value = pick(header, 'value')
    for r in rows[1:]:
        labels.add(r[stat])
        if 'rank' in r[stat].lower():
            continue
        v = r[value].strip()
        if not v or not re.fullmatch(r'\d+(\.0+)?', v):
            continue
        n = re.sub(r'\s+', ' ', r[name]).strip()
        if not n or n.lower().startswith(('all ', 'total')):
            continue
        yield int(r[year][:4]), n, sex, int(float(v))


def top_names(counts):
    """[[name, rank, count], ...] for the top 100; equal counts share a rank."""
    out, rank, last = [], 0, None
    for i, (name, count) in enumerate(sorted(counts.items(), key=lambda e: (-e[1], e[0])), 1):
        if count != last:
            rank, last = i, count
        if rank > TOP:
            break
        out.append([name, rank, count])
    return out


def main():
    raw = arg('raw', os.path.join(REPO, 'data/ie-raw'))
    names = json.load(open(os.path.join(REPO, 'data/names.json'), encoding='utf-8'))
    pool = {}
    for n in names:
        pool.setdefault(fold(n['name']), n['name'])

    counts = defaultdict(int)  # (year, sex, key) -> births
    by_spelling = defaultdict(int)  # (key, spelling) -> births since 2015
    published = defaultdict(lambda: defaultdict(int))  # (year, sex) -> spelling -> births
    labels = set()
    years = set()
    for table, sex in TABLES.items():
        for year, name, s, count in read_table(os.path.join(raw, f'{table}.csv'), sex, labels):
            key = fold(name)
            counts[(year, s, key)] += count
            published[(year, s)][name] += count
            if year >= 2015:
                by_spelling[(key, name)] += count
            years.add(year)

    # The spelling most parents used recently (Caoimhe, not the rarer Caoímhe).
    spelled = {}
    for (key, name), c in sorted(by_spelling.items(), key=lambda e: -e[1]):
        spelled.setdefault(key, name)

    years = sorted(years)
    records = []
    for year in years:
        for sex in ('M', 'F'):
            entries = sorted(
                ((pool[k], c) for (y, s, k), c in counts.items() if y == year and s == sex and k in pool),
                key=lambda e: (-e[1], e[0]),
            )
            for rank, (name, count) in enumerate(entries, 1):
                records.append({'name': name, 'gender': sex, 'year': year, 'rank': rank, 'count': count})

    out_dir = os.path.join(REPO, 'data/ie')
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'popularity.json'), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in records) + '\n]\n')

    # The top 100s for the website's /names/ireland-baby-names/: every name, in Bambino or
    # not, with spellings counted separately (Rían and Rian) as the CSO ranks them.
    with open(os.path.join(out_dir, 'national.json'), 'w', encoding='utf-8') as f:
        json.dump(
            {'ireland': {str(y): {sex: top_names(published[(y, sex)]) for sex in 'FM'} for y in years[-TOP_YEARS:]}},
            f, ensure_ascii=False, separators=(',', ':'),
        )
        f.write('\n')

    latest = years[-1]
    lines = [
        f'Irish popularity: {years[0]}-{latest}, {len(records):,} records '
        f'({len({r["name"] for r in records}):,} Bambino names).',
        '',
        f'CSO statistics seen: {"; ".join(sorted(labels))}',
        '',
    ]
    for sex, label in (('F', 'girls'), ('M', 'boys')):
        top = [r['name'] for r in records if r['year'] == latest and r['gender'] == sex][:10]
        lines.append(f'- {latest} top {label}: {", ".join(top)}')

    recent = defaultdict(int)
    for (y, s, k), c in counts.items():
        if y > latest - 5 and k not in pool:
            recent[(s, k)] += c
    missing = sorted(recent.items(), key=lambda e: -e[1])
    lines += [
        '',
        f'Names given 50+ times in {latest - 4}-{latest} that Bambino lacks '
        f'({sum(1 for _, c in missing if c >= 50)}): '
        + ', '.join(f'{spelled.get(k, k)} ({s})' for (s, k), c in missing if c >= 50),
    ]
    # Pool names Irish parents mostly spell with a fada (Oisin -> Oisín): a
    # starting list for data/name-corrections displayName entries.
    accented = sorted(
        {pool[k]: spelled[k] for k in spelled if k in pool and spelled[k] != pool[k] and fold(spelled[k]) == k
         and spelled[k].lower() != pool[k].lower()}.items()
    )
    with open(os.path.join(out_dir, 'accented-spellings.json'), 'w', encoding='utf-8') as f:
        json.dump([{'name': a, 'displayName': b} for a, b in accented], f, indent=1, ensure_ascii=False)
        f.write('\n')
    lines += ['', f'Pool names usually spelled with a fada in Ireland ({len(accented)}): '
              + ', '.join(b for _, b in accented)]
    md = '\n'.join(lines)
    print(md)
    if arg('summary'):
        open(arg('summary'), 'w', encoding='utf-8').write(md + '\n')
    with open(os.path.join(out_dir, 'missing-names.json'), 'w', encoding='utf-8') as f:
        json.dump(
            [{'name': spelled.get(k, k), 'gender': s, 'births': c} for (s, k), c in missing if c >= 10],
            f,
            indent=1,
            ensure_ascii=False,
        )
        f.write('\n')


if __name__ == '__main__':
    main()
