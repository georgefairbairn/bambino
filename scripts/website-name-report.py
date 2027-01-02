#!/usr/bin/env python3
"""
Builds website/data/name-report.json: the figures behind the yearly
"Bambino baby name report" page (/names/<year>-report/, website/names.mjs
writeReport).

It joins a raw swipe study run (the JSON between SWIPE_STUDY_BEGIN/END in the
swipe-study.yml job log, saved by growth runs to project files
growth/swipe-study/<date>.json) with the latest two years of US (SSA) ranks and
the latest UK ranks. All study figures are already anonymous aggregates with
minimum sample sizes (convex/insights.ts); this script only picks and sorts.

The page shows:
  - agree: names both partners like most often (top 10)
  - split: names that split couples most often (top 10)
  - picks: "our picks" for the coming year: names Bambino users like (15%+)
    that sit outside the US top 100 and climbed 20+ places in the latest SSA
    year, biggest climb first
  - girls / boys: most liked names (top 10)

Left out everywhere, as on the other study pages: Wren and Wrenley (George),
Arabic-origin names (marketing visuals rule) and the "popular names users
skip" list. Spelling twins (Nora/Norah, Elliot/Elliott) keep only the first.

The report year stays the one already in name-report.json (a January run
must not turn the 2027 report into 2028); pass --year to start a new one.
swipe-study.yml runs this after each monthly study, so the page stays current.

Usage: python3 scripts/website-name-report.py --study=<raw run json> [--year=2028]
"""
import argparse
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
OUT = os.path.join(ROOT, 'website', 'data', 'name-report.json')

TOP = 10
PICKS = 8
PICK_MIN_LIKE, PICK_MIN_CLIMB, PICK_RANKS = 15, 20, (101, 700)
SKIP_NAMES = {'Wren', 'Wrenley'}


def read(path):
    with open(os.path.join(DATA, path)) as f:
        return json.load(f)


def twin_key(name):
    """Nora/Norah, Elliot/Elliott, Blair/Blaire, Maisie/Maisy share a key."""
    k = name.lower()
    k = re.sub(r'(.)\1', r'\1', k)
    k = re.sub(r'(h|e)$', '', k)
    k = re.sub(r'(ie|y|ey)$', 'i', k)
    return k


def current_year():
    try:
        with open(OUT) as f:
            return json.load(f).get('year')
    except FileNotFoundError:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--study', required=True)
    ap.add_argument('--year', type=int)
    args = ap.parse_args()
    with open(args.study) as f:
        study = json.load(f)

    names = {n['name']: n for n in read('names.json')}
    skip_users = {r['name'] for r in study.get('leastLikedTop100', [])}

    def ok(name):
        origin = (names.get(name, {}).get('origin') or '').lower()
        return name not in SKIP_NAMES and 'arabic' not in origin and name not in skip_users

    def top(rows, n=TOP):
        out, seen = [], set()
        for r in rows:
            k = twin_key(r['name'])
            if not ok(r['name']) or k in seen:
                continue
            seen.add(k)
            out.append(r)
            if len(out) == n:
                break
        return out

    us_years = sorted(
        int(f[len('popularity-'):-len('.json')])
        for f in os.listdir(os.path.join(DATA, 'ssa'))
        if re.fullmatch(r'popularity-\d{4}\.json', f)
    )
    latest, prior = us_years[-1], us_years[-2]
    us = {y: {(r['name'], r['gender']): r['rank'] for r in read(f'ssa/popularity-{y}.json')} for y in (latest, prior)}
    uk_rows = read('uk/popularity.json')
    uk_year = max(r['year'] for r in uk_rows)
    uk = {(r['name'], r['gender']): r['rank'] for r in uk_rows if r['year'] == uk_year}

    def slim(r, *keys):
        g = 'F' if r['gender'] == 'female' else 'M'
        out = {'name': r['name'], 'gender': r['gender'], 'usRank': us[latest].get((r['name'], g))}
        for k in keys:
            out[k] = r[k]
        return out

    # Every name the study reports, for the picks and the CSV.
    every = {}
    for k in ('couplesAgreeMost', 'mostDivisive', 'underrated'):
        for r in study[k]:
            every.setdefault(r['name'], r)
    for rows in study['mostLiked'].values():
        for r in rows:
            every.setdefault(r['name'], r)

    picks = []
    for r in every.values():
        g = 'F' if r['gender'] == 'female' else 'M'
        now, before = us[latest].get((r['name'], g)), us[prior].get((r['name'], g))
        if not (now and before and ok(r['name'])):
            continue
        climb = before - now
        if r['likePct'] >= PICK_MIN_LIKE and PICK_RANKS[0] <= now <= PICK_RANKS[1] and climb >= PICK_MIN_CLIMB:
            picks.append(
                {
                    'name': r['name'],
                    'gender': r['gender'],
                    'likePct': r['likePct'],
                    'usRank': now,
                    'usRankBefore': before,
                    'climb': climb,
                    'ukRank': uk.get((r['name'], g)),
                }
            )
    picks.sort(key=lambda p: -p['climb'])
    picks = top(picks, PICKS)

    report = {
        'year': args.year or current_year() or int(study['generatedAt'][:4]) + 1,
        'generatedAt': study['generatedAt'],
        'thresholds': study['thresholds'],
        'totals': study['totals'],
        'usYears': [prior, latest],
        'ukYear': uk_year,
        'agree': [slim(r, 'bothLikePct', 'splitPct', 'likePct') for r in top(study['couplesAgreeMost'])],
        'split': [slim(r, 'splitPct', 'bothLikePct', 'likePct') for r in top(study['mostDivisive'])],
        'picks': picks,
        'girls': [slim(r, 'likePct') for r in top(study['mostLiked']['girls'])],
        'boys': [slim(r, 'likePct') for r in top(study['mostLiked']['boys'])],
    }
    with open(OUT, 'w') as f:
        json.dump(report, f, indent=1)
        f.write('\n')
    print(f'wrote {OUT}: {len(report["agree"])} agree, {len(report["split"])} split, {len(picks)} picks')


if __name__ == '__main__':
    main()
