/**
 * Starter Instagram grid for the Bambino profile (George, 2026-09-23).
 *
 * The name lists are US Social Security Administration data from the app's
 * own `namePopularity` table, queried on production on 2026-09-23. Every name
 * is in the app's `names` table, so anyone who sees a post can find it there.
 */

export type Gender = 'female' | 'male';

export interface ListRow {
  name: string;
  gender: Gender;
  /** The headline figure, right-aligned. */
  stat: string;
  /** Small print under the name. */
  note: string;
}

export interface NameList {
  title: string;
  subtitle: string;
  rows: readonly ListRow[];
}

const risingRow = (name: string, gender: Gender, then: number, now: number): ListRow => ({
  name,
  gender,
  stat: `↑ ${(then - now).toLocaleString('en-US')}`,
  note: `#${then.toLocaleString('en-US')} → #${now}`,
});

/** Among the 2023 top 200, the biggest climbs in rank since 2018. */
export const RISING_GIRLS: NameList = {
  title: 'Fastest-rising girl names',
  subtitle: 'Places climbed in the US, 2018 to 2023',
  rows: [
    risingRow('Wrenley', 'female', 2427, 175),
    risingRow('Alora', 'female', 921, 199),
    risingRow('Alaia', 'female', 584, 120),
    risingRow('Lainey', 'female', 460, 54),
    risingRow('Oaklynn', 'female', 543, 157),
    risingRow('Wren', 'female', 468, 195),
    risingRow('Hallie', 'female', 461, 194),
    risingRow('Maeve', 'female', 334, 73),
    risingRow('Oakley', 'female', 389, 153),
    risingRow('Margot', 'female', 358, 148),
  ],
};

export const RISING_BOYS: NameList = {
  title: 'Fastest-rising boy names',
  subtitle: 'Places climbed in the US, 2018 to 2023',
  rows: [
    risingRow('Stetson', 'male', 586, 183),
    risingRow('Tate', 'male', 494, 197),
    risingRow('Luka', 'male', 321, 95),
    risingRow('Adonis', 'male', 366, 174),
    risingRow('Walker', 'male', 266, 85),
    risingRow('Atlas', 'male', 290, 111),
    risingRow('Theo', 'male', 243, 78),
    risingRow('Enzo', 'male', 227, 90),
    risingRow('Thiago', 'male', 200, 72),
    // Ties with Arlo on 119 places; Adriel ranked higher in 2023.
    risingRow('Adriel', 'male', 232, 113),
  ],
};

const comebackRow = (
  name: string,
  gender: Gender,
  in1920: number,
  low: { rank: number; year: number },
  now: number,
): ListRow => ({
  name,
  gender,
  stat: `#${now} in 2023`,
  note: `#${in1920} in 1920 · #${low.rank.toLocaleString('en-US')} in ${low.year}`,
});

/**
 * Top 100 in 1920, fell below #400 at their lowest (1950–2000, worst single
 * year), and back in the top 100 in 2023, the newest year in the app's data.
 * Ordered by 2023 rank.
 */
export const COMEBACKS: NameList = {
  title: 'Classic names making a comeback',
  subtitle: 'US top 100 in 1920, then out of fashion for decades',
  rows: [
    comebackRow('Emma', 'female', 46, { rank: 463, year: 1976 }, 2),
    comebackRow('Eleanor', 'female', 25, { rank: 693, year: 1986 }, 14),
    comebackRow('Violet', 'female', 77, { rank: 1290, year: 1990 }, 16),
    comebackRow('Hazel', 'female', 34, { rank: 1334, year: 1983 }, 18),
    comebackRow('Leo', 'male', 48, { rank: 486, year: 1995 }, 18),
    comebackRow('Ella', 'female', 88, { rank: 1152, year: 1987 }, 32),
    comebackRow('Lucy', 'female', 94, { rank: 588, year: 1978 }, 40),
    comebackRow('Stella', 'female', 82, { rank: 1328, year: 1995 }, 46),
    comebackRow('Lillian', 'female', 18, { rank: 487, year: 1978 }, 55),
    comebackRow('Josephine', 'female', 28, { rank: 498, year: 1987 }, 64),
  ],
};

const rankRow = (name: string, gender: Gender, rank: number, note: string): ListRow => ({
  name,
  gender,
  stat: `#${rank}`,
  note,
});

/** Season and holiday names, ordered by 2023 rank. */
export const DECEMBER: NameList = {
  title: 'Names for a December baby',
  subtitle: 'With their US rank in 2023',
  rows: [
    rankRow('Aurora', 'female', 22, 'Latin, “dawn”'),
    rankRow('Ivy', 'female', 38, 'English, the evergreen climber'),
    rankRow('Natalie', 'female', 63, 'Latin, “birthday”'),
    rankRow('Rowan', 'male', 76, 'Irish, the red-berried tree'),
    rankRow('Juniper', 'female', 113, 'Latin, the evergreen shrub'),
    rankRow('Jasper', 'male', 122, 'Persian, “treasurer”'),
    rankRow('Noelle', 'female', 206, 'French, “birth”'),
    rankRow('Winter', 'female', 369, 'English, the season itself'),
    rankRow('Holly', 'female', 451, 'English, the holly tree'),
    rankRow('Noel', 'male', 451, 'French, “birth”'),
  ],
};

/**
 * Swipe study (convex/insights.ts, figures from the 2026-12-17 run): anonymous totals from
 * swipes in the app. Figures must match website/data/swipe-study.json.
 */
const studyRow = (name: string, gender: Gender, pct: number, note: string): ListRow => ({
  name,
  gender,
  stat: `${Math.round(pct)}%`,
  note,
});

export const COUPLES_AGREE: NameList = {
  title: 'Names couples agree on',
  subtitle: 'Share of couples where both partners liked it',
  rows: [
    studyRow('Miles', 'male', 26.3, 'liked by 23% of people'),
    studyRow('Louis', 'male', 25, 'liked by 11% of people'),
    studyRow('Skylar', 'female', 25, 'liked by 16% of people'),
    studyRow('Theodore', 'male', 24, 'liked by 25% of people'),
    studyRow('Charlie', 'female', 23.1, 'liked by 25% of people'),
    studyRow('Sawyer', 'male', 22.2, 'liked by 16% of people'),
    studyRow('Oliver', 'male', 21.7, 'liked by 27% of people'),
    studyRow('Arlo', 'male', 20, 'liked by 19% of people'),
    studyRow('Eleanor', 'female', 20, 'liked by 22% of people'),
    studyRow('Quinn', 'female', 20, 'liked by 23% of people'),
  ],
};

export const COUPLES_SPLIT: NameList = {
  title: 'Names that split couples',
  subtitle: 'Share of couples where one liked it and one passed',
  rows: [
    studyRow('Sage', 'female', 58.3, 'liked by 23% of people'),
    studyRow('Madison', 'female', 55.6, 'liked by 19% of people'),
    studyRow('Norah', 'female', 50, 'liked by 19% of people'),
    studyRow('Frankie', 'female', 50, 'liked by 18% of people'),
    studyRow('Harper', 'female', 50, 'liked by 21% of people'),
    studyRow('Stevie', 'female', 44.4, 'liked by 15% of people'),
    studyRow('Holly', 'female', 44.4, 'liked by 12% of people'),
    studyRow('Freya', 'female', 42.9, 'liked by 17% of people'),
    studyRow('Nora', 'female', 42.9, 'liked by 23% of people'),
    studyRow('Bennett', 'male', 41.7, 'liked by 14% of people'),
  ],
};

export const MOST_LIKED: NameList = {
  title: 'The most liked names in Bambino',
  subtitle: 'Share of people who liked the name when it came up',
  rows: [
    studyRow('Elliott', 'male', 30, 'Boy name'),
    studyRow('Maisie', 'female', 27.9, 'Girl name'),
    studyRow('Emerson', 'female', 27.1, 'Girl name'),
    studyRow('Oliver', 'male', 26.5, 'Boy name'),
    studyRow('Elliot', 'male', 25.8, 'Boy name'),
    studyRow('Rowan', 'male', 25.8, 'Boy name'),
    studyRow('Ellie', 'female', 25.5, 'Girl name'),
    studyRow('Charlie', 'female', 25.4, 'Girl name'),
    studyRow('Violet', 'female', 24.8, 'Girl name'),
    studyRow('Theodore', 'male', 24.8, 'Boy name'),
  ],
};

/** The newest SSA year in the app (data/ssa/popularity-2025.json). */
export const TOP_GIRLS_2025: NameList = {
  title: 'The top 10 girl names',
  subtitle: 'US, 2025, the newest Social Security data',
  rows: [
    rankRow('Olivia', 'female', 1, 'Latin, “olive tree”'),
    rankRow('Charlotte', 'female', 2, 'French, “free man”'),
    rankRow('Emma', 'female', 3, 'Germanic, “whole”'),
    rankRow('Amelia', 'female', 4, 'Germanic, “work”'),
    rankRow('Sophia', 'female', 5, 'Greek, “wisdom”'),
    rankRow('Mia', 'female', 6, 'Scandinavian, “beloved”'),
    rankRow('Isabella', 'female', 7, 'Italian, a form of Elizabeth'),
    rankRow('Evelyn', 'female', 8, 'English, from Aveline'),
    rankRow('Sofia', 'female', 9, 'Greek, “wisdom”'),
    rankRow('Eliana', 'female', 10, 'Hebrew, “my God has answered”'),
  ],
};

/** The boys' half of TOP_GIRLS_2025, from the same file. */
export const TOP_BOYS_2025: NameList = {
  title: 'The top 10 boy names',
  subtitle: 'US, 2025, the newest Social Security data',
  rows: [
    rankRow('Liam', 'male', 1, 'Irish, short for William'),
    rankRow('Noah', 'male', 2, 'Hebrew, “rest”'),
    rankRow('Oliver', 'male', 3, 'Norman French, linked to “olive tree”'),
    rankRow('Theodore', 'male', 4, 'Greek, “gift of God”'),
    rankRow('Henry', 'male', 5, 'Germanic, “ruler of the home”'),
    rankRow('James', 'male', 6, 'English, a form of Jacob'),
    rankRow('Elijah', 'male', 7, 'Hebrew, “my God is Yahweh”'),
    rankRow('Mateo', 'male', 8, 'Spanish, a form of Matthew'),
    rankRow('William', 'male', 9, 'Germanic, “will” and “helmet”'),
    rankRow('Lucas', 'male', 10, 'Latin, a form of Luke'),
  ],
};

/** Names whose meanings are about light or brightness, by US rank in 2025 (data/ssa/popularity-2025.json). */
export const LIGHT_NAMES: NameList = {
  title: 'Names that mean light',
  subtitle: 'With their US rank, 2025',
  rows: [
    rankRow('Ellie', 'female', 24, 'Greek, “bright” or “torch”'),
    rankRow('Lucy', 'female', 25, 'Latin, from lux, “light”'),
    rankRow('Elena', 'female', 42, 'Greek, “bright” or “torch”'),
    rankRow('Clara', 'female', 63, 'Latin, “clear” or “bright”'),
    rankRow('Claire', 'female', 68, 'French, “clear” or “bright”'),
    rankRow('Lucia', 'female', 83, 'Latin, from lux, “light”'),
    rankRow('Phoebe', 'female', 157, 'Greek, “bright”'),
    rankRow('Elio', 'male', 388, 'Italian, from Helios, “sun”'),
    rankRow('Uriel', 'male', 446, 'Hebrew, “God is my light”'),
    rankRow('Lucian', 'male', 462, 'Latin, “of light”'),
  ],
};

/** Names with a link to Christmas, by US rank in 2025 (data/ssa/popularity-2025.json). */
export const CHRISTMAS: NameList = {
  title: 'Christmas-inspired names',
  subtitle: 'With their US rank, 2025',
  rows: [
    rankRow('Gabriel', 'male', 37, 'Hebrew, “God is my strength”'),
    rankRow('Ivy', 'female', 39, 'English, the winter evergreen'),
    rankRow('Stella', 'female', 52, 'Latin, “star”'),
    rankRow('Natalie', 'female', 89, 'Latin, “birthday”, for Christmas Day'),
    rankRow('Nicholas', 'male', 112, 'Greek, “victory of the people”'),
    rankRow('Evangeline', 'female', 147, 'Greek, “good news”'),
    rankRow('Noelle', 'female', 202, 'French, “Christmas”'),
    rankRow('Holly', 'female', 416, 'English, the holly tree'),
    rankRow('Joy', 'female', 419, 'English, “joy”'),
    rankRow('Noel', 'male', 478, 'French, “Christmas”'),
  ],
};

/** Among the 2025 top 200, the biggest climbs in rank since 2024 (data/ssa/). */
export const RISING_2025: NameList = {
  title: 'Names on the rise',
  subtitle: 'Biggest climbs into the US top 200, 2024 to 2025',
  rows: [
    risingRow('Ailani', 'female', 327, 168),
    risingRow('Eithan', 'male', 226, 97),
    risingRow('Elian', 'male', 237, 147),
    risingRow('Ailany', 'female', 101, 14),
    risingRow('Scottie', 'female', 202, 126),
    risingRow('Aziel', 'male', 254, 186),
    risingRow('Colter', 'male', 218, 157),
    risingRow('Kaylani', 'female', 240, 185),
    risingRow('Callan', 'male', 242, 190),
    risingRow('Blair', 'female', 218, 169),
  ],
};

/** Names about dawn, hope, life or something new, by US rank in 2025 (data/ssa/popularity-2025.json). */
export const FRESH_START: NameList = {
  title: 'Names for a new beginning',
  subtitle: 'With their US rank, 2025',
  rows: [
    rankRow('Aurora', 'female', 15, 'Latin, “dawn”'),
    rankRow('Zoe', 'female', 31, 'Greek, “life”'),
    rankRow('Nova', 'female', 46, 'Latin, “new”'),
    rankRow('Daisy', 'female', 75, 'English, “day’s eye”'),
    rankRow('Xavier', 'male', 108, 'Basque, “new house”'),
    rankRow('Eva', 'female', 134, 'Hebrew, “life”'),
    rankRow('Vivienne', 'female', 172, 'Latin, “alive”'),
    rankRow('Hope', 'female', 352, 'English, the word “hope”'),
    rankRow('Renata', 'female', 481, 'Latin, “reborn”'),
    rankRow('Nadia', 'female', 565, 'Slavic, “hope”'),
  ],
};

/** Names whose meanings are animals, by US rank in 2025 (data/ssa/popularity-2025.json). */
export const ANIMALS: NameList = {
  title: 'Names with animal meanings',
  subtitle: 'With their US rank, 2025',
  rows: [
    rankRow('Leo', 'male', 19, 'Latin, “lion”'),
    rankRow('Callum', 'male', 118, 'Scottish, “dove”'),
    rankRow('Jonah', 'male', 128, 'Hebrew, “dove”'),
    rankRow('Leon', 'male', 138, 'Greek, “lion”'),
    rankRow('Ariella', 'female', 174, 'Hebrew, “lion of God”'),
    rankRow('Ronan', 'male', 247, 'Irish, “little seal”'),
    rankRow('Rachel', 'female', 250, 'Hebrew, “ewe”'),
    rankRow('Melissa', 'female', 420, 'Greek, “honeybee”'),
    rankRow('Leona', 'female', 429, 'Latin, “lion”'),
    rankRow('Paloma', 'female', 792, 'Spanish, “dove”'),
  ],
};

const ukRow = (name: string, gender: Gender, uk: number, us: number): ListRow => ({
  name,
  gender,
  stat: `#${uk}`,
  note: `#${us.toLocaleString('en-US')} in the US`,
});

/**
 * In the UK top 50 but outside the US top 250, both 2025, by UK rank. UK ranks are within
 * Bambino's names, as the app shows them (data/uk/popularity.json, ONS and NRS).
 */
export const BIG_IN_UK: NameList = {
  title: 'Big in the UK, not in the US',
  subtitle: 'With their UK rank, 2025',
  rows: [
    ukRow('Florence', 'female', 6, 391),
    ukRow('Poppy', 'female', 7, 292),
    ukRow('Freddie', 'male', 10, 1491),
    ukRow('Archie', 'male', 11, 301),
    ukRow('Alfie', 'male', 16, 1969),
    ukRow('Rosie', 'female', 19, 283),
    ukRow('Harry', 'male', 19, 771),
    ukRow('Louie', 'male', 28, 596),
    ukRow('Lottie', 'female', 30, 528),
    ukRow('Teddy', 'male', 35, 819),
  ],
};

const auRow = (name: string, gender: Gender, au: number, uk: number): ListRow => ({
  name,
  gender,
  stat: `#${au}`,
  note: `#${uk} in the UK`,
});

/**
 * Every name in the Australian top 50 but outside the UK top 125, both 2025, by Australian rank.
 * Australia is the NSW, Victoria and Queensland top 100 lists added together (data/au/popularity.json).
 */
export const BIG_IN_AUSTRALIA: NameList = {
  title: 'Big in Australia, not in the UK',
  subtitle: 'With their Australian rank, 2025',
  rows: [
    auRow('Harvey', 'male', 18, 139),
    auRow('Archer', 'male', 27, 154),
    auRow('Audrey', 'female', 31, 324),
    auRow('Billie', 'female', 33, 145),
    auRow('Patrick', 'male', 39, 131),
    auRow('Lachlan', 'male', 40, 238),
    auRow('Xavier', 'male', 41, 277),
    auRow('Remi', 'female', 46, 146),
    auRow('Lainey', 'female', 47, 219),
    auRow('Spencer', 'male', 48, 175),
  ],
};

export const LISTS = {
  'rising-girls': RISING_GIRLS,
  'rising-boys': RISING_BOYS,
  comebacks: COMEBACKS,
  december: DECEMBER,
  'couples-agree': COUPLES_AGREE,
  'couples-split': COUPLES_SPLIT,
  'most-liked': MOST_LIKED,
  'top-girls-2025': TOP_GIRLS_2025,
  'top-boys-2025': TOP_BOYS_2025,
  'light-names': LIGHT_NAMES,
  christmas: CHRISTMAS,
  'rising-2025': RISING_2025,
  'fresh-start': FRESH_START,
  'big-in-uk': BIG_IN_UK,
  'big-in-australia': BIG_IN_AUSTRALIA,
  animals: ANIMALS,
} as const;
export type ListId = keyof typeof LISTS;

/**
 * One grid tile. `frame` posts are stills of the Feed-format ad (already
 * Instagram's 4:5), `brand` and `list` have their own layouts, and `reel`
 * reuses a rendered ad.
 */
export type PostSlide =
  | { kind: 'frame'; frame: number; hook: 'looking' | 'cant-agree' }
  | { kind: 'brand' }
  | { kind: 'list'; list: ListId };

export interface GridPost {
  slug: string;
  /** One slide is a single image; several make a carousel. */
  slides: readonly PostSlide[] | 'reel';
}

/**
 * The grid as it should read, top-left first. Instagram puts the newest post
 * top-left, so these get posted in reverse: the last one here goes up first.
 */
export const GRID: readonly GridPost[] = [
  { slug: 'reel-looking', slides: 'reel' },
  { slug: 'brand', slides: [{ kind: 'brand' }] },
  {
    slug: 'how-it-works',
    slides: [
      { kind: 'frame', frame: 175, hook: 'looking' },
      { kind: 'frame', frame: 255, hook: 'looking' },
      { kind: 'frame', frame: 330, hook: 'looking' },
      { kind: 'frame', frame: 599, hook: 'looking' },
    ],
  },
  { slug: 'filters', slides: [{ kind: 'frame', frame: 425, hook: 'looking' }] },
  { slug: 'cant-agree', slides: [{ kind: 'frame', frame: 30, hook: 'cant-agree' }] },
  { slug: 'popularity', slides: [{ kind: 'frame', frame: 510, hook: 'looking' }] },
  { slug: 'rising-girls', slides: [{ kind: 'list', list: 'rising-girls' }] },
  { slug: 'comebacks', slides: [{ kind: 'list', list: 'comebacks' }] },
  { slug: 'rising-boys', slides: [{ kind: 'list', list: 'rising-boys' }] },
];

/* ------------------------------------------------------------------------ */
/* Social batch 1 (December 2026). Ranks from the app's namePopularity      */
/* table (data/popularity.json, US SSA, newest year 2023); meanings and     */
/* pronunciations from the app's names table (data/names.json).             */
/* ------------------------------------------------------------------------ */

export interface Spotlight {
  name: string;
  gender: Gender;
  phonetic: string;
  origin: string;
  meaning: string;
  /** Rank milestones, oldest first. `null` rank means outside the top 1,000. */
  ranks: readonly { year: number; rank: number }[];
}

export const SPOTLIGHTS = {
  juniper: {
    name: 'Juniper',
    gender: 'female',
    phonetic: 'JOO-nih-per',
    origin: 'Latin',
    meaning:
      'From juniperus, the hardy evergreen shrub long linked with protection, healing and endurance.',
    ranks: [
      { year: 1973, rank: 4197 },
      { year: 2013, rank: 638 },
      { year: 2023, rank: 113 },
    ],
  },
  silas: {
    name: 'Silas',
    gender: 'male',
    phonetic: 'SY-lus',
    origin: 'Latin',
    meaning:
      'Often traced to Silvanus, the Roman god of forests, so “of the forest”. Warm, earthy and short.',
    ranks: [
      { year: 1990, rank: 962 },
      { year: 2010, rank: 219 },
      { year: 2025, rank: 71 },
    ],
  },
  atlas: {
    name: 'Atlas',
    gender: 'male',
    phonetic: 'AT-lass',
    origin: 'Greek',
    meaning:
      'The Titan of Greek myth who had to hold up the sky. The name may come from a Greek word meaning “to endure”.',
    ranks: [
      { year: 2000, rank: 4426 },
      { year: 2015, rank: 487 },
      { year: 2025, rank: 75 },
    ],
  },
} as const satisfies Record<string, Spotlight>;
export type SpotlightId = keyof typeof SPOTLIGHTS;

export interface Tips {
  eyebrow: string;
  title: string;
  items: readonly { head: string; body: string }[];
}

export const TIPS = {
  'name-tests': {
    eyebrow: 'Before you decide',
    title: 'Four tests for a baby name',
    items: [
      { head: 'Say it with your surname', body: 'First, middle and last, out loud, a few times.' },
      { head: 'Call it across a park', body: 'Check that it is easy to hear and to shout.' },
      { head: 'Check the initials', body: 'Make sure they don’t spell something you don’t want.' },
      { head: 'Think about nicknames', body: 'People may shorten it. Check you like the short version.' },
    ],
  },
  'agree-together': {
    eyebrow: 'Choosing together',
    title: 'How to agree on a name',
    items: [
      { head: 'Start apart', body: 'Make your own lists before you compare them.' },
      { head: 'Vetoes are free', body: 'Either of you can rule a name out, no reason needed.' },
      { head: 'Look for patterns', body: 'Both like Hazel and Ivy? Try more nature names.' },
      { head: 'Live with it', body: 'Use your front-runner for a week before you decide.' },
    ],
  },
} as const satisfies Record<string, Tips>;
export type TipsId = keyof typeof TIPS;

export interface VersusSide {
  name: string;
  gender: Gender;
  rank: number;
  meaning: string;
  /** The year of `rank` (US). Defaults to 2023. */
  year?: number;
}

export interface Versus {
  title: string;
  a: VersusSide;
  b: VersusSide;
}

export const VERSUS = {
  'hazel-ivy': {
    title: 'Which one would you pick?',
    a: { name: 'Hazel', gender: 'female', rank: 21, year: 2025, meaning: 'The hazel tree' },
    b: { name: 'Ivy', gender: 'female', rank: 39, year: 2025, meaning: 'The climbing evergreen plant' },
  },
  'henry-theodore': {
    title: 'Which one would you pick?',
    a: { name: 'Henry', gender: 'male', rank: 5, year: 2025, meaning: 'Ruler of the home' },
    b: { name: 'Theodore', gender: 'male', rank: 4, year: 2025, meaning: 'Gift of God' },
  },
  'felix-jasper': {
    title: 'Which one would you pick?',
    a: { name: 'Felix', gender: 'male', rank: 175, year: 2025, meaning: 'Happy or lucky' },
    b: { name: 'Jasper', gender: 'male', rank: 129, year: 2025, meaning: 'Treasurer' },
  },
} as const satisfies Record<string, Versus>;
export type VersusId = keyof typeof VERSUS;
