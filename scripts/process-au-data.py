#!/usr/bin/env python3
"""Builds Australian name popularity from state registry lists (issue #289).

    python3 scripts/process-au-data.py [--raw=data/au-raw] [--summary=out.md]

Australia has no national baby-name list. NSW, Victoria and Queensland (about
three quarters of births) each publish their top 100 names per sex per year,
downloaded into data/au-raw/ by .github/workflows/au-name-data.yml:

    nsw/popular-baby-names.csv   Rank,Name,Number,Gender,Year       1952-
    vic/<year>.xlsx              top 100, male then female columns  2008-
    qld/*1960-to-2005.csv        Name,Sex,Year,Count                1960-2005
    qld/*top-100-*-<year>.csv    Girl Names,Count,Boy Names,Count   2006-

For each year the counts are summed across the states that published, then
ranked within Bambino's own names (the same way the SSA data is ranked), and
written one record per line to data/au/popularity.json:

    {"name": "Charlotte", "gender": "F", "year": 2025, "rank": 1, "count": 1099}

A name that is top 100 in one state but not another only counts that state's
births, so ranks below the top few dozen are approximate. Names in the latest
year's lists that Bambino doesn't have yet are reported, not added.

Each state's own top 100 for its last few years also goes to
data/au/states.json, with the registry's counts and ranks (every name, not
just Bambino's), for the state ranking pages on the website:

    {"nsw": {"2025": {"F": [["Charlotte", 1, 501], ...], "M": [...]}}, ...}

Each entry is [name, rank, count], ranked by count with ties sharing a rank.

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

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def arg(key, default=None):
    for a in sys.argv[1:]:
        if a.startswith(f'--{key}='):
            return a.split('=', 1)[1]
    return default


def sex_code(value):
    v = str(value).strip().lower()
    if v in ('male', 'm', 'boy', 'boys'):
        return 'M'
    if v in ('female', 'f', 'girl', 'girls'):
        return 'F'
    raise ValueError(f'Unknown sex {value!r}')


def clean_name(value):
    return re.sub(r'\s+', ' ', str(value)).strip()


def read_csv(path):
    with open(path, newline='', encoding='utf-8-sig') as f:
        return list(csv.reader(f))


def nsw(raw):
    """Yields (state, year, name, sex, count)."""
    rows = read_csv(os.path.join(raw, 'nsw/popular-baby-names.csv'))
    header = [h.strip().lower() for h in rows[0]]
    i_name, i_count = header.index('name'), header.index('number')
    i_sex, i_year = header.index('gender'), header.index('year')
    for r in rows[1:]:
        if len(r) <= max(i_name, i_count, i_sex, i_year) or not r[i_name].strip():
            continue
        yield 'nsw', int(r[i_year]), clean_name(r[i_name]), sex_code(r[i_sex]), int(r[i_count])


def qld(raw):
    for path in sorted(glob.glob(os.path.join(raw, 'qld/*.csv'))):
        rows = read_csv(path)
        header = [h.strip().lower() for h in rows[0]]
        if header[:4] == ['name', 'sex', 'year', 'count']:
            for r in rows[1:]:
                if len(r) >= 4 and r[0].strip():
                    yield 'qld', int(r[2]), clean_name(r[0]), sex_code(r[1]), int(r[3])
            continue
        m = re.search(r'(\d{4})\.csv$', path)
        if not m or 'girl' not in header[0] or 'boy' not in header[2]:
            raise ValueError(f'Unexpected QLD layout in {path}: {rows[0]}')
        year = int(m.group(1))
        for r in rows[1:]:
            for i_name, sex in ((0, 'F'), (2, 'M')):
                if len(r) > i_name + 1 and r[i_name].strip() and r[i_name + 1].strip():
                    yield 'qld', year, clean_name(r[i_name]), sex, int(r[i_name + 1])


def vic(raw):
    """Victoria's sheets change layout most years, but always list male names
    in the left-hand name column and female names in the right-hand one. The
    name columns are found from the first row that has two (name, count)
    pairs."""
    for path in sorted(glob.glob(os.path.join(raw, 'vic/*.xlsx'))):
        year = int(re.search(r'(\d{4})\.xlsx$', path).group(1))
        rows = list(openpyxl.load_workbook(path, read_only=True).active.iter_rows(values_only=True))

        def pair_cols(row):
            return [
                i
                for i in range(len(row) - 1)
                if isinstance(row[i], str)
                and re.fullmatch(r"[A-Za-z][A-Za-z' -]*", row[i].strip())
                and isinstance(row[i + 1], (int, float))
            ]

        cols = next((c for c in (pair_cols(r) for r in rows) if len(c) == 2), None)
        if not cols:
            raise ValueError(f'No male/female name columns found in {path}')
        for r in rows:
            for i, sex in zip(cols, ('M', 'F')):
                if i + 1 < len(r) and isinstance(r[i], str) and isinstance(r[i + 1], (int, float)):
                    yield 'vic', year, clean_name(r[i]), sex, int(r[i + 1])


# Known typos in a registry's download, checked against its own web page:
# (state, year, sex, lower name, count) -> the right name.
CORRECTIONS = {
    # The 2024 spreadsheet lists Sophie twice; bdm.vic.gov.au/popular-baby-names-victoria-2024
    # has Sophie 18th (218) and Sophia 28th (174). See #854.
    ('vic', 2024, 'F', 'sophie', 174): 'Sophia',
}


def registry_rows(raw):
    """Every (state, year, name, sex, count) with typos corrected and each name
    once per state, year and sex. A row repeated word for word counts once
    (QLD 2018 lists Nevaeh twice); a name with two different counts stops the
    run, because adding them up invents a rank (#854)."""
    seen = {}
    for source in (nsw, vic, qld):
        for state, year, name, sex, count in source(raw):
            name = CORRECTIONS.get((state, year, sex, name.lower(), count), name)
            key = (state, year, sex, name.lower())
            if key in seen:
                if seen[key] != count:
                    raise ValueError(
                        f'{name} is listed twice for {state} {year} {sex} ({seen[key]} and {count}). '
                        "Check the registry's web page and add the right name to CORRECTIONS."
                    )
                continue
            seen[key] = count
            yield state, year, name, sex, count


def main():
    raw = arg('raw', os.path.join(REPO, 'data/au-raw'))
    names = json.load(open(os.path.join(REPO, 'data/names.json'), encoding='utf-8'))
    # Registries differ in case (NSW is upper case); match on lower case and
    # keep Bambino's spelling.
    pool = {n['name'].lower(): n['name'] for n in names}

    counts = defaultdict(int)  # (year, sex, lower name) -> births
    spelled = {}  # lower name -> registry spelling, for the missing-names report
    states_by_year = defaultdict(set)
    by_state = defaultdict(lambda: defaultdict(int))  # (state, year, sex) -> {lower name: births}
    for state, year, name, sex, count in registry_rows(raw):
        by_state[(state, year, sex)][name.lower()] += count
        key = name.lower()
        if key not in pool:
            # Registries occasionally add accents (VIC 2024 has "Nóra").
            folded = unicodedata.normalize('NFKD', key).encode('ascii', 'ignore').decode()
            if folded in pool:
                key = folded
        counts[(year, sex, key)] += count
        spelled.setdefault(key, name.title() if name.isupper() else name)
        states_by_year[year].add(state)

    records = []
    years = sorted(states_by_year)
    for year in years:
        for sex in ('M', 'F'):
            entries = sorted(
                ((pool[k], c) for (y, s, k), c in counts.items() if y == year and s == sex and k in pool),
                key=lambda e: (-e[1], e[0]),
            )
            for rank, (name, count) in enumerate(entries, 1):
                records.append({'name': name, 'gender': sex, 'year': year, 'rank': rank, 'count': count})

    out_dir = os.path.join(REPO, 'data/au')
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'popularity.json'), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in records) + '\n]\n')

    with open(os.path.join(out_dir, 'states.json'), 'w', encoding='utf-8') as f:
        f.write(regional_json(by_state, lambda k: pool.get(k) or spelled.get(k) or k.title()))

    latest = years[-1]
    lines = [
        f'Australian popularity: {years[0]}-{latest}, {len(records):,} records '
        f'({len({r["name"] for r in records}):,} Bambino names).',
        '',
        'States per year: '
        + '; '.join(
            f'{a}-{b} {"+".join(sorted(s)).upper()}'
            for a, b, s in _spans(years, states_by_year)
        ),
        '',
    ]
    for sex, label in (('F', 'girls'), ('M', 'boys')):
        top = [r['name'] for r in records if r['year'] == latest and r['gender'] == sex][:10]
        lines.append(f'- {latest} top {label}: {", ".join(top)}')
    recent = {k for (y, s, k) in counts if y >= latest - 4}
    missing = sorted(spelled[k] for k in recent if k not in pool)
    lines += [
        '',
        f'Names in the {latest - 4}-{latest} state lists that Bambino lacks ({len(missing)}): '
        + ', '.join(missing),
    ]
    md = '\n'.join(lines)
    print(md)
    if arg('summary'):
        open(arg('summary'), 'w', encoding='utf-8').write(md + '\n')
    missing_path = os.path.join(out_dir, 'missing-names.json')
    with open(missing_path, 'w', encoding='utf-8') as f:
        json.dump(
            [
                {'name': spelled[k], 'gender': s}
                for s, k in sorted({(s, k) for (y, s, k) in counts if y >= latest - 4 and k not in pool})
            ],
            f,
            indent=1,
            ensure_ascii=False,
        )
        f.write('\n')


def regional_json(by_region, spell, top=100, keep=6):
    """Each region's top `top` names per sex for its last `keep` years, as
    {region: {year: {sex: [[name, rank, count], ...]}}}, one year per line.
    Ranks go by count, with tied names sharing a rank (as the registries do)."""
    out = defaultdict(dict)
    for region in sorted({r for r, _, _ in by_region}):
        region_years = sorted({y for r, y, _ in by_region if r == region})[-keep:]
        for year in region_years:
            out[region][year] = {}
            for sex in ('F', 'M'):
                entries = sorted(by_region.get((region, year, sex), {}).items(), key=lambda e: (-e[1], e[0]))
                rows, rank = [], 0
                for i, (key, count) in enumerate(entries, 1):
                    if not rows or count != rows[-1][2]:
                        rank = i
                    if rank > top:
                        break
                    rows.append([spell(key), rank, count])
                out[region][year][sex] = rows
    lines = []
    for region, by_year in out.items():
        body = ',\n'.join(f'  "{y}": ' + json.dumps(v, ensure_ascii=False) for y, v in sorted(by_year.items()))
        lines.append(f'"{region}": {{\n{body}\n}}')
    return '{\n' + ',\n'.join(lines) + '\n}\n'


def _spans(years, states_by_year):
    """Groups consecutive years that have the same set of states."""
    spans = []
    for y in years:
        s = states_by_year[y]
        if spans and spans[-1][2] == s and spans[-1][1] == y - 1:
            spans[-1][1] = y
        else:
            spans.append([y, y, s])
    return spans


if __name__ == '__main__':
    main()
