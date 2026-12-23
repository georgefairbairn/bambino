import type { NameList } from './data';
import data from './victoria.json';

/**
 * Victoria's (Australia) yearly top names. victoria.json is written by
 * scripts/victoria-post.py when the state announces a new year; until then it
 * holds the last official list, so the templates always show real figures.
 */
export interface VictoriaName {
  name: string;
  gender: 'female' | 'male';
  origin: string;
  phonetic: string;
  meaning: string;
  rank: number;
  /** Rank the year before, or null if the name wasn't in that year's top 100. */
  was: number | null;
}

export const VICTORIA = data as {
  year: number;
  girls: VictoriaName[];
  boys: VictoriaName[];
};

const lastYear = VICTORIA.year - 1;

export const wasLine = (n: VictoriaName) =>
  n.was === null ? `Outside the top 100 in ${lastYear}` : `#${n.was} in ${lastYear}`;

export const move = ({ rank, was }: VictoriaName) => {
  if (was === null) return 'New';
  if (was === rank) return 'Same';
  return was > rank ? `↑ ${was - rank}` : `↓ ${rank - was}`;
};

export const victoriaList = (sex: 'girls' | 'boys'): NameList => ({
  title: `Victoria’s top ${sex}’ names of ${VICTORIA.year}`,
  subtitle: `Victoria, Australia. Moves since ${lastYear}`,
  rows: VICTORIA[sex].map((n) => ({ name: n.name, gender: n.gender, stat: move(n), note: wasLine(n) })),
});
