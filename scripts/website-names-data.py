#!/usr/bin/env python3
"""
Builds website/data/names.json: the names, popularity history and lists that
website/build.mjs turns into the /names/ pages on bambinobaby.xyz.

Phase 1 (issue #492) publishes about 500 names: the most popular and fastest
rising in the US, UK and Australia, plus the "vintage names that are back"
lists. Raise the limits below to publish more.

Inputs (all in data/):
  names.json                  name, gender, origin, meaning, phonetic
  popularity.json, popularity-new.json, ssa/popularity-<year>.json   US (SSA)
  uk/popularity.json          England and Wales (ONS) + Scotland (NRS)
  au/popularity.json          NSW + VIC + QLD top-100 lists summed
  au/states.json, uk/nations.json, us/states.json, ca/provinces.json,
  ie/national.json            each place's own top 100s, for the ranking pages

Ranks in these files are within Bambino's names. The pool holds every name in
the US and UK top 1000, so ranks up to 1000 match the official ones (US 2024
checked against SSA's published top 5). AU ranks only cover the state top-100
lists, so the site shows them up to 100.

Usage: python3 scripts/website-names-data.py
"""
import glob
import json
import math
import os
import re
import unicodedata
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
OUT = os.path.join(ROOT, 'website', 'data', 'names.json')

US_TOP, UK_TOP, AU_TOP, RISING = 200, 150, 100, 25
RANK_LIMIT = {'us': 1000, 'uk': 1000, 'au': 100}


def read(path):
    with open(os.path.join(DATA, path)) as f:
        return json.load(f)


def series(rows):
    out = defaultdict(dict)
    for r in rows:
        out[(r['name'], r['gender'])][r['year']] = (r['rank'], r['count'])
    return out


us_rows = read('popularity.json') + read('popularity-new.json')
for path in sorted(glob.glob(os.path.join(DATA, 'ssa', 'popularity-*.json'))):
    with open(path) as f:
        us_rows += json.load(f)
POP = {'us': series(us_rows), 'uk': series(read('uk/popularity.json')), 'au': series(read('au/popularity.json'))}
LATEST = {k: max(y for s in v.values() for y in s) for k, v in POP.items()}
FIRST = {k: min(y for s in v.values() for y in s) for k, v in POP.items()}

NAMES = {n['name']: n for n in read('names.json')}


def fold(name):
    return unicodedata.normalize('NFKD', name.lower()).encode('ascii', 'ignore').decode()


# Registries differ on accents (Éabha in Ireland's list, Eabha in Bambino's pool).
FOLDED = {}
for _n in NAMES:
    FOLDED.setdefault(fold(_n), _n)


def pool_name(name):
    """Bambino's spelling of a registry's name, or None."""
    return name if name in NAMES else FOLDED.get(fold(name))


def slugify(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def rank(country, name, gender, year=None):
    s = POP[country].get((name, gender), {})
    return s.get(year or LATEST[country], (None, 0))[0]


# A name counts as gender-neutral on the site when the less common sex got at least this
# share of its US and UK births since NEUTRAL_SINCE. The app pool's own 'neutral' label is
# much looser (it covers Mary and Robert), so the pages go by who the name is given to.
NEUTRAL_SHARE, NEUTRAL_SINCE = 0.10, 2016


def births(name, gender, countries, since):
    return sum(c for k in countries for y, (_, c) in POP[k].get((name, gender), {}).items() if y >= since)


def site_gender(name):
    """female, male or neutral, from birth records; the pool's label if there are none."""
    f, m = (births(name, G, ('us', 'uk'), NEUTRAL_SINCE) for G in 'FM')
    if not f + m:
        return NAMES[name]['gender']
    if min(f, m) / (f + m) >= NEUTRAL_SHARE:
        return 'neutral'
    return 'female' if f > m else 'male'


GENDERS = {n: site_gender(n) for n in NAMES}


def best_gender(name):
    """F or M for a name's popularity series; neutral names use the more common one."""
    if GENDERS[name] in ('female', 'male'):
        return GENDERS[name][0].upper()
    total = {G: births(name, G, ('us', 'uk'), NEUTRAL_SINCE) for G in 'FM'}
    return max(total, key=total.get)


def top(country, gender, n):
    year = LATEST[country]
    rows = [(s[year][0], nm) for (nm, g), s in POP[country].items() if g == gender and year in s]
    return [nm for _, nm in sorted(rows) if nm in NAMES][:n]


def rising(country, gender, n, span=5):
    year = LATEST[country]
    # Australia's figures are the state top-100 lists, so only ranks within the top 100
    # are published, and a name missing from the earlier year counts as just past it.
    limit, missing = (RANK_LIMIT['au'], RANK_LIMIT['au'] + 1) if country == 'au' else (500, 5000)
    out = []
    for (nm, g), s in POP[country].items():
        if g != gender or nm not in NAMES or year not in s or s[year][0] > limit:
            continue
        before = s.get(year - span, (missing, 0))[0]
        if country == 'au':
            before = min(before, missing)
        out.append((math.log(before / s[year][0]), nm))
    return [nm for _, nm in sorted(out, reverse=True)[:n]]


def comeback(gender):
    """In the US top 200 before 1930, out of the top 250 from 1960 to 1999, top 500 now."""
    out = []
    for (nm, g), s in POP['us'].items():
        if g != gender or nm not in NAMES:
            continue
        early = [s[y][0] for y in range(1880, 1930) if y in s]
        if not early or min(early) > 200:
            continue
        if min(s.get(y, (99999, 0))[0] for y in range(1960, 2000)) < 250:
            continue
        now = s.get(LATEST['us'], (99999, 0))[0]
        if now <= 500:
            out.append((now, nm))
    return [nm for _, nm in sorted(out)]


GENDER_WORD = {'F': 'girl', 'M': 'boy'}
lists = []


def add_list(slug, title, intro, names_, gender, country='us', group='Popular'):
    lists.append(
        {'slug': slug, 'title': title, 'intro': intro, 'names': names_, 'gender': gender,
         'country': country, 'group': group}
    )


# A page, once published, stays: a data refresh that drops a name or list from the
# picks below must not turn an indexed URL into a 404.
PUBLISHED_NAMES, PUBLISHED_LISTS = set(), set()
if os.path.exists(OUT):
    with open(OUT) as f:
        _prev = json.load(f)
    PUBLISHED_NAMES = {v['name'] for v in _prev['names'].values()}
    PUBLISHED_LISTS = {l['slug'] for l in _prev['lists']}

chosen = set(n for n in PUBLISHED_NAMES if n in NAMES)
for G in 'FM':
    w = GENDER_WORD[G]
    us_top, uk_top, au_top = top('us', G, US_TOP), top('uk', G, UK_TOP), top('au', G, AU_TOP)
    back, us_up, uk_up = comeback(G), rising('us', G, RISING), rising('uk', G, RISING)
    au_up = rising('au', G, RISING)
    chosen.update(us_top, uk_top, au_top, back, us_up, uk_up, au_up)
    add_list(f'top-{w}-names-us', f'Top 100 {w} names in the US',
             f"The 100 most popular {w} names given in the US in {LATEST['us']}, from Social Security Administration records.",
             us_top[:100], G, 'us')
    add_list(f'top-{w}-names-uk', f'Top 100 {w} names in the UK',
             f"The 100 most popular {w} names in England, Wales and Scotland in {LATEST['uk']}, from ONS and National Records of Scotland figures combined.",
             uk_top[:100], G, 'uk')
    add_list(f'top-{w}-names-australia', f'Top 100 {w} names in Australia',
             f"The 100 most popular {w} names in New South Wales, Victoria and Queensland in {LATEST['au']}, combined from the state registries.",
             au_top[:100], G, 'au')
    add_list(f'vintage-{w}-names', f'Vintage {w} names that are back',
             f"{len(back)} {w} names that were in the US top 200 before 1930, were outside it for decades, and are back in the top 500 today. Ranked by {LATEST['us']} popularity.",
             back, G, 'us', 'Trends')
    add_list(f'rising-{w}-names-us', f'Fastest-rising {w} names in the US',
             f"The {RISING} {w} names that climbed furthest up the US rankings between {LATEST['us'] - 5} and {LATEST['us']}, among names now in the top 500.",
             us_up, G, 'us', 'Trends')
    add_list(f'rising-{w}-names-uk', f'Fastest-rising {w} names in the UK',
             f"The {RISING} {w} names that climbed furthest up the UK rankings between {LATEST['uk'] - 5} and {LATEST['uk']}, among names now in the top 500.",
             uk_up, G, 'uk', 'Trends')
    add_list(f'rising-{w}-names-australia', f'Fastest-rising {w} names in Australia',
             f"The {RISING} {w} names that climbed furthest up the rankings in New South Wales, Victoria and Queensland combined between {LATEST['au'] - 5} and {LATEST['au']}, among names now in the top 100.",
             au_up, G, 'au', 'Trends')

# Names for the year ahead: the fastest climbers in the US, UK and Australia, for the
# "baby names <next year>" searches that spike around New Year. Built from real rising
# data, so the intros say where the names come from rather than predicting anything.
NEXT_YEAR = max(LATEST.values()) + 2
DEPTH = {c: defaultdict(int) for c in POP}
for c in POP:
    for s_ in POP[c].values():
        for y, (r, _) in s_.items():
            DEPTH[c][y] = max(DEPTH[c][y], r)


def climbers(gender, n):
    best = {}
    for c in ('us', 'uk', 'au'):
        year = LATEST[c]
        if FIRST[c] > year - 5:  # too few years of data to measure a climb
            continue
        for (nm, g), s in POP[c].items():
            if g != gender or nm not in NAMES or year not in s or s[year][0] > 200:
                continue
            # A name missing from the earlier year was below that year's published list, so
            # count it as just past the list's end rather than at an arbitrary rank.
            # Capped at 1000 so a jump from obscurity doesn't outrank a broad, steady climb.
            before = min(s.get(year - 5, (DEPTH[c][year - 5] + 1, 0))[0], 1000)
            score = math.log(before / s[year][0])
            best[nm] = max(best.get(nm, 0), score)
    return [nm for nm, _ in sorted(best.items(), key=lambda kv: -kv[1])[:n]]


SOURCE_YEARS = f"between {LATEST['us'] - 5} and {LATEST['us']}"
ahead = {G: climbers(G, 40) for G in 'FM'}
chosen.update(ahead['F'], ahead['M'])
mixed = [n for pair in zip(ahead['F'][:25], ahead['M'][:25]) for n in pair]
next_year_lists = [
    (f'baby-names-{NEXT_YEAR}', f'Baby names for {NEXT_YEAR}: names that are rising', mixed, None,
     f"The 25 girl names and 25 boy names that climbed furthest in the US, the UK or Australia {SOURCE_YEARS}. Every name here is now in the top 200 in at least one of the three."),
    (f'girl-names-{NEXT_YEAR}', f'Baby girl names for {NEXT_YEAR}', ahead['F'], 'F',
     f"The 40 girl names that climbed furthest in the US, the UK or Australia {SOURCE_YEARS}. Every name here is now in the top 200 in at least one of the three."),
    (f'boy-names-{NEXT_YEAR}', f'Baby boy names for {NEXT_YEAR}', ahead['M'], 'M',
     f"The 40 boy names that climbed furthest in the US, the UK or Australia {SOURCE_YEARS}. Every name here is now in the top 200 in at least one of the three."),
]
lists[0:0] = [
    {'slug': slug, 'title': title, 'intro': intro, 'names': names_, 'gender': g, 'country': 'best',
     'group': f'For {NEXT_YEAR}'}
    for slug, title, names_, g, intro in next_year_lists
]

# Gender-neutral names that are popular in the US.
neutral = sorted(
    (min(rank('us', n, 'F') or 99999, rank('us', n, 'M') or 99999), n)
    for n in NAMES if GENDERS[n] == 'neutral'
)
neutral = [n for r, n in neutral if r <= 1000][:50]
chosen.update(neutral)
add_list('gender-neutral-names', 'Popular gender-neutral names',
         f"Names given to both girls and boys. At least one in ten babies with each name since {NEUTRAL_SINCE} was of the less common sex, in US and UK records. Ranked by their highest US position in {LATEST['us']}.",
         neutral, None, 'us', 'Trends')


def popularity_score(name):
    """The best rank the site shows for a name, so lists run in the order they print."""
    G = best_gender(name)
    ranks = {c: rank(c, name, G) for c in POP}
    return min([r for c, r in ranks.items() if r and r <= RANK_LIMIT[c]]
               or [min((r + 1000 for r in ranks.values() if r), default=99999)])


# Names by origin: the most popular names of each common origin that have a page.
# "American" is skipped: it marks modern coinages rather than an origin people browse by.
origins = defaultdict(lambda: {'F': [], 'M': []})
for n, v in NAMES.items():
    if GENDERS[n] != 'neutral' and n in chosen and v['origin'] != 'American':
        origins[v['origin']][best_gender(n)].append(n)
for origin, by_gender in sorted(origins.items(), key=lambda kv: -sum(len(x) for x in kv[1].values())):
    for G, pool in by_gender.items():
        ranked = sorted((popularity_score(n), n) for n in pool)
        ranked = [n for s, n in ranked if s <= 1000][:40]
        if len(ranked) < 12 and f'{slugify(origin)}-{GENDER_WORD[G]}-names' not in PUBLISHED_LISTS:
            continue
        w = GENDER_WORD[G]
        add_list(f'{slugify(origin)}-{w}-names', f'{origin} {w} names',
                 f"Popular {w} names of {origin} origin, ranked by their best position in the US, UK or Australia in {LATEST['us']}.",
                 ranked, G, 'best', 'By origin')

# Names by meaning. Picked by hand from the meanings of names that have a page, so each
# list only holds names whose meaning really is the theme (not "bright fame" for light).
MEANING_LISTS = [
    ('names-that-mean-light', 'Names that mean light',
     'light, bright, sun or dawn',
     ['Alba', 'Aurora', 'Ayla', 'Claire', 'Clara', 'Elena', 'Elio', 'Eliora', 'Ellie', 'Helena',
      'Inara', 'Lainey', 'Lena', 'Lucia', 'Lucille', 'Lucy', 'Nellie', 'Noura', 'Phoebe', 'Solana',
      'Zahra']),
    ('names-that-mean-strong', 'Names that mean strong or brave',
     'strength, bravery or a warrior',
     ['Andres', 'Andrew', 'Angus', 'Archie', 'Audrey', 'Aziel', 'Brielle', 'Callan', 'Eithan',
      'Ethan', 'Ezekiel', 'Finlay', 'Finley', 'Gabriel', 'Gabriella', 'Hamza', 'Harvey', 'Koa',
      'Lenny', 'Leonardo', 'Louie', 'Louis', 'Luis', 'Matilda', 'Millie', 'Murphy', 'Valentina',
      'Valeria', 'Valerie', 'Wyatt']),
    ('names-that-mean-flower', 'Names that mean flower',
     'a flower, a blossom or a bloom',
     ['Alani', 'Daisy', 'Florence', 'Hana', 'Jasmine', 'Leilani', 'Liliana', 'Lillian',
      'Lilly', 'Lily', 'Magnolia', 'Poppy', 'Rosa', 'Rosalie', 'Rose', 'Rosie', 'Violet', 'Zahra',
      'Zainab', 'Zara']),
    ('names-that-mean-star-moon-sky', 'Names that mean star, moon or sky',
     'a star, the moon, the sky or heaven',
     ['Ailani', 'Ayla', 'Celeste', 'Esther', 'Kaylani', 'Kehlani', 'Leilani', 'Luna', 'Nevaeh',
      'Nova', 'Stella']),
    ('nature-names-trees-meadows', 'Nature names: trees, woods and meadows',
     'a tree, a wood or a meadow',
     ['Alani', 'Arley', 'Ashley', 'Ashton', 'Aspen', 'Blakely', 'Daphne', 'Elowyn', 'Everleigh', 'Everly',
      'Hadley', 'Hailey', 'Harley', 'Hazel', 'Ivy', 'Juniper', 'Lennox', 'Magnolia', 'Marley',
      'Oakley', 'Oaklynn', 'Olive', 'Olivia', 'Ollie', 'Rowan', 'Rylee', 'Silas', 'Stanley',
      'Sylvie', 'Wesley', 'Willow', 'Wrenlee', 'Wrenley']),
    ('names-that-mean-king-queen-noble', 'Names that mean king, queen or noble',
     'a king, queen, prince, princess, ruler or noble',
     ['Ada', 'Adalynn', 'Adelaide', 'Adeline', 'Ailani', 'Albert', 'Ali', 'Alice', 'Alina',
      'Allison', 'Amir', 'Amira', 'Arya', 'Aubrey', 'Audrey', 'Ayra', 'Etta', 'Freddie',
      'Frederick', 'Grady', 'Hallie', 'Harriet', 'Harrison', 'Harry', 'Hattie', 'Heidi', 'Henry',
      'Kaylani', 'Kinsley', 'Nolan', 'Orhan', 'Orla', 'Patrick', 'Reggie', 'Ronnie', 'Rory',
      'Ryan', 'Sadie', 'Sara', 'Sarah', 'Syed']),
]
for slug, title, theme, pool in MEANING_LISTS:
    pool = [n for n in pool if n in chosen and n in NAMES]
    ranked = [n for s, n in sorted((popularity_score(n), n) for n in pool)]
    add_list(slug, title,
             f"Popular names whose meaning is {theme}, for girls and boys. Ranked by their best position in the US, UK or Australia in {LATEST['us']}.",
             ranked, None, 'best', 'By meaning')

# Short names: four letters or fewer.
for G in 'FM':
    w = GENDER_WORD[G]
    pool = [n for n in chosen if n in NAMES and len(n) <= 4 and GENDERS[n] == ('female' if G == 'F' else 'male')]
    ranked = [n for s, n in sorted((popularity_score(n), n) for n in pool)][:40]
    add_list(f'short-{w}-names', f'Short {w} names',
             f"Popular {w} names with four letters or fewer, ranked by their best position in the US, UK or Australia in {LATEST['us']}.",
             ranked, G, 'best', 'By style')

# Names by first letter, for "girl names starting with A" style searches. Only letters
# with enough named pages to make a useful list.
for G in 'FM':
    w = GENDER_WORD[G]
    by_letter = defaultdict(list)
    for n in chosen:
        if n in NAMES and best_gender(n) == G:
            by_letter[n[0].upper()].append(n)
    for letter in sorted(by_letter):
        ranked = [n for s, n in sorted((popularity_score(n), n) for n in by_letter[letter])][:40]
        if len(ranked) < 12 and f'{w}-names-starting-with-{letter.lower()}' not in PUBLISHED_LISTS:
            continue
        add_list(f'{w}-names-starting-with-{letter.lower()}', f'{w.capitalize()} names starting with {letter}',
                 f"Popular {w} names beginning with {letter}, ranked by their best position in the US, UK or Australia in {LATEST['us']}.",
                 ranked, G, 'best', 'By first letter')

# Names that are popular in the UK or Australia but still rare in the US: a list only
# Bambino's side-by-side data can make.
for G in 'FM':
    w = GENDER_WORD[G]
    gems = []
    for n in set(top('uk', G, UK_TOP)) | set(top('au', G, AU_TOP)):
        best_abroad = min(r for r in (rank('uk', n, G), rank('au', n, G), 99999) if r)
        us = rank('us', n, G) or 99999
        if best_abroad <= 100 and us > 400:
            gems.append((best_abroad, n))
    gems = [n for _, n in sorted(gems)][:40]
    chosen.update(gems)
    add_list(f'british-and-australian-{w}-names', f'British and Australian {w} names that are less common in the US',
             f"{w.capitalize()} names in the top 100 in the UK or Australia in {LATEST['uk']} that rank outside the US top 400. Ranked by their best position in the UK or Australia.",
             gems, G, 'best', 'Trends')

chosen = sorted(n for n in chosen if n in NAMES)
chosen_set = set(chosen)


def pack(s, limit):
    years = sorted(y for y in s if s[y][0] <= limit * 3)
    if not years:
        return None
    y0, y1 = years[0], years[-1]
    return {
        'start': y0,
        'rank': [s[y][0] if y in s else None for y in range(y0, y1 + 1)],
        'count': [s[y][1] if y in s else None for y in range(y0, y1 + 1)],
    }


def curve(name, G):
    s = POP['us'].get((name, G), {})
    return [math.log(s.get(y, (5000, 0))[0]) for y in range(1940, LATEST['us'] + 1)]


def corr(a, b):
    ma, mb = sum(a) / len(a), sum(b) / len(b)
    num = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    den = math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))
    return num / den if den else 0


genders = {n: best_gender(n) for n in chosen}
curves = {n: curve(n, genders[n]) for n in chosen}
out_names = {}
for n in chosen:
    v, G = NAMES[n], genders[n]
    peers = [m for m in chosen if m != n and genders[m] == G]
    similar = sorted(peers, key=lambda m: -corr(curves[n], curves[m]))[:8]
    out_names[slugify(n)] = {
        'name': n,
        'gender': {'female': 'F', 'male': 'M', 'neutral': 'N'}[GENDERS[n]],
        'series': G,
        'origin': v['origin'],
        'meaning': v['meaning'],
        'phonetic': v['phonetic'],
        **{k: pack(POP[k].get((n, G), {}), RANK_LIMIT[k]) for k in POP},
        'similar': [slugify(m) for m in similar],
        'lists': [l['slug'] for l in lists if n in l['names']],
    }

for l in lists:
    rows = []
    for n in l['names']:
        G = l['gender'] or best_gender(n)
        if l['slug'] == 'gender-neutral-names':  # ranked by the better of its two US ranks
            G = min('FM', key=lambda g: (rank('us', n, g) or 99999, g != G))
        row = {'name': n, 'slug': slugify(n) if n in chosen_set else None, 'gender': G}
        # A name's page follows the sex it is mostly given to. On a list for the other sex
        # (Riley among the UK's boys) the row needs that sex's own ranks.
        if row['slug'] and G != genders[n]:
            row['pop'] = {k: pack(POP[k].get((n, G), {}), RANK_LIMIT[k]) for k in POP}
        rows.append(row)
    l['rows'] = rows
    del l['names']

# State and nation rankings (NSW, VIC, QLD; England and Wales, Scotland; US states): each
# registry's own top 100 girls and boys for its newest year, with the official ranks
# and counts, and the move since the year before. Every name in the list is shown;
# names with a page link to it. Registries publish the previous year in January
# (Australian states), March (Scotland), May (SSA, US states) and the second half of
# the year (ONS).
REGIONS = [
    ('nsw', 'au', 'nsw-baby-names', 'New South Wales', 'NSW', 'the NSW Registry of Births, Deaths and Marriages'),
    ('vic', 'au', 'victoria-baby-names', 'Victoria', 'Victoria', 'Births, Deaths and Marriages Victoria'),
    ('qld', 'au', 'queensland-baby-names', 'Queensland', 'Queensland', 'the Queensland Registry of Births, Deaths and Marriages'),
    ('ew', 'uk', 'england-and-wales-baby-names', 'England and Wales', 'England and Wales', 'the Office for National Statistics'),
    ('sco', 'uk', 'scotland-baby-names', 'Scotland', 'Scotland', 'National Records of Scotland'),
] + [
    # US states, from the SSA's state data (data/us/states.json, scripts/process-us-states.py).
    # The ten states with the most births first; adding a state is one line here.
    (code, 'us', f'{slug}-baby-names', place, place, 'the Social Security Administration')
    for code, slug, place in (
        ('ca', 'california', 'California'),
        ('tx', 'texas', 'Texas'),
        ('fl', 'florida', 'Florida'),
        ('ny', 'new-york', 'New York'),
        ('pa', 'pennsylvania', 'Pennsylvania'),
        ('il', 'illinois', 'Illinois'),
        ('oh', 'ohio', 'Ohio'),
        ('ga', 'georgia', 'Georgia'),
        ('nc', 'north-carolina', 'North Carolina'),
        ('mi', 'michigan', 'Michigan'),
    )
] + [
    ('canada', 'ca', 'canada-baby-names', 'Canada', 'Canada',
     'the Quebec, Ontario and Alberta lists added together'),
    ('ontario', 'ca', 'ontario-baby-names', 'Ontario', 'Ontario', 'ServiceOntario'),
    ('quebec', 'ca', 'quebec-baby-names', 'Quebec', 'Quebec', 'Retraite Québec'),
    ('alberta', 'ca', 'alberta-baby-names', 'Alberta', 'Alberta', 'the Government of Alberta'),
    ('ireland', 'ie', 'ireland-baby-names', 'Ireland', 'Ireland', 'the Central Statistics Office'),
]
# Pages for a whole country, which have no other places in the country to compare with.
COUNTRYWIDE = {'canada', 'ireland'}
# Names never put in a highlighted spot (George's calls): no Arabic names, never Wren.
NOT_HIGHLIGHTED = {'Wren'}


def highlightable(name):
    v = NAMES.get(pool_name(name))
    return bool(v) and v['origin'] != 'Arabic' and not any(name.startswith(n) for n in NOT_HIGHLIGHTED)


def risers(rows):
    """The names already in last year's top 100 that climbed furthest, 10 places or more."""
    up = [(r['rank'] - r['prev'], r['rank'], r['name']) for r in rows
          if r['prev'] and r['prev'] - r['rank'] >= 10 and highlightable(r['name'])]
    return [{'name': n, 'rank': r, 'prev': r - d} for d, r, n in sorted(up)[:4]]


regional = {}
for path in ('au/states.json', 'uk/nations.json', 'us/states.json', 'ca/provinces.json', 'ie/national.json'):
    if os.path.exists(os.path.join(DATA, path)):
        regional.update(read(path))
regions = []
for key, country, slug, place, short, source in REGIONS:
    if key not in regional:
        continue
    by_year = regional[key]
    year = max(by_year, key=int)
    prev = by_year.get(str(int(year) - 1), {})
    out = {'slug': slug, 'key': key, 'country': country, 'place': place, 'short': short,
           'source': source, 'year': int(year), 'girls': [], 'boys': []}
    if key in COUNTRYWIDE:
        out['countrywide'] = True
    climbers_ = []
    climbs = []  # every climb into or within the top 50, highlighted or not
    for sex, field in (('F', 'girls'), ('M', 'boys')):
        before = {n: r for n, r, _ in prev.get(sex, [])}
        for n, r, c in by_year[year][sex]:
            match = pool_name(n)
            entry = NAMES.get(match)
            row = {'name': n, 'rank': r, 'count': c,
                   'prev': before.get(n) if prev else None, 'isNew': bool(prev) and n not in before,
                   'slug': slugify(match) if match in chosen_set else None,
                   'meaning': entry['meaning'] if entry else ''}
            out[field].append(row)
            if prev and r <= 50:
                climbs.append((row['prev'] or len(prev[sex]) + 1) - r)
            if (row['prev'] and entry and entry['origin'] != 'Arabic'
                    and n not in NOT_HIGHLIGHTED and r <= 50):
                climbers_.append((row['prev'] - r, n, sex))
    out['climber'] = None
    if climbers_:
        up, n, sex = max(climbers_)
        if up >= 5:
            # "The biggest climber" only when no other name climbed as far, counting the
            # names we don't highlight.
            only = sum(c >= up for c in climbs) == 1
            out['climber'] = {'name': n, 'up': up, 'gender': sex, 'biggest': only}
    out['prevYear'] = int(year) - 1 if prev else None
    out['risers'] = {field: risers(out[field]) for field in ('girls', 'boys')}
    regions.append(out)

# Names that rank much higher in one place than elsewhere in its country. US states
# compare with the whole US, by the share of the country's babies with that name born in the
# state; the other registries compare with each other, by rank.
STANDOUT_GAP = 20
for r in regions:
    r['standouts'] = {'girls': [], 'boys': []}
    if r.get('countrywide'):
        continue
    for G, field in (('F', 'girls'), ('M', 'boys')):
        found = []
        for row in r[field]:
            if not highlightable(row['name']):
                continue
            if r['country'] == 'us':
                us_rank, us_count = POP['us'].get((row['name'], G), {}).get(r['year'], (None, 0))
                if not us_rank or us_rank - row['rank'] < STANDOUT_GAP:
                    continue
                score = row['count'] / us_count
                elsewhere = [{'place': 'the US', 'rank': us_rank, 'limit': RANK_LIMIT['us']}]
            else:
                elsewhere = [{'place': o['place'], 'limit': 100,
                              'rank': next((x['rank'] for x in o[field] if x['name'] == row['name']), None)}
                             for o in regions if o['country'] == r['country'] and o is not r
                             and not o.get('countrywide')]
                nearest = min(e['rank'] or 101 for e in elsewhere)
                if nearest - row['rank'] < STANDOUT_GAP:
                    continue
                score = nearest / row['rank']
            found.append((-score, row['name'], {'name': row['name'], 'rank': row['rank'], 'elsewhere': elsewhere}))
        r['standouts'][field] = [e for *_, e in sorted(found, key=lambda f: f[:2])[:5 if r['country'] == 'us' else 4]]

# Where in the US each name is most popular, for the name pages: the states it ranks
# highest in, those where it is #1, and how many of the 50 states have it in their top
# 100 (Washington, D.C. is left out). Follows the sex the name is mostly given to.
STATE_NAMES = dict(zip(
    'al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj '
    'nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy'.split(),
    'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|'
    'Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|'
    'Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|'
    'New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|'
    'Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|'
    'West Virginia|Wisconsin|Wyoming'.split('|')))
assert len(STATE_NAMES) == 50
US_STATES = read('us/states.json')
STATE_YEAR = max(US_STATES['ca'], key=int)
STATE_PREV = str(int(STATE_YEAR) - 2)


def state_ranks(name, sex, year):
    """[(rank, -babies, state)] for the states with the name in their top 100, best first."""
    return sorted((r, -c, STATE_NAMES[key]) for key in STATE_NAMES
                  for n, r, c in US_STATES[key][year][sex] if n == name and r <= 100)


for n in out_names.values():
    now = state_ranks(n['name'], n['series'], STATE_YEAR)
    if now:
        n['states'] = {
            'year': int(STATE_YEAR), 'count': len(now), 'prevYear': int(STATE_PREV),
            'prevCount': len(state_ranks(n['name'], n['series'], STATE_PREV)),
            'first': [s for _, _, s in sorted((c, r, s) for r, c, s in now if r == 1)],
            # Whole ranks only, so a tie is never cut in half.
            'best': [[s, r] for r, _, s in now
                     if r > 1 and sum(q <= r for q, _, _ in now if q > 1) <= 5],
        }

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as f:
    json.dump({'latest': LATEST, 'rankLimit': RANK_LIMIT, 'names': out_names, 'lists': lists,
               'regions': regions}, f, separators=(',', ':'))
print(f'{len(out_names)} names, {len(lists)} lists, {len(regions)} state/nation rankings -> '
      f'{os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) // 1024} KB)')
