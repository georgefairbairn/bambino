// The Boy / Girl / Both filter (#864). A name labelled male or female shows
// under its own filter; a neutral name is given to both, so it shows under
// either one.

export type GenderFilter = 'boy' | 'girl' | 'both';

/** The name genders a filter lets through, or null when it lets everything through. */
export function gendersFor(filter: GenderFilter | undefined): readonly string[] | null {
  if (filter === 'boy') return ['male', 'neutral'];
  if (filter === 'girl') return ['female', 'neutral'];
  return null;
}

/** Merge lists that are each in sortKey order into one list in sortKey order. */
export async function* mergeBySortKey<T extends { sortKey: number }>(
  sources: AsyncIterable<T>[],
): AsyncGenerator<T> {
  const iterators = sources.map((s) => s[Symbol.asyncIterator]());
  try {
    const heads = await Promise.all(iterators.map((it) => it.next()));
    for (;;) {
      let first = -1;
      for (let i = 0; i < heads.length; i++) {
        const head = heads[i]!;
        if (head.done) continue;
        const best = first === -1 ? undefined : heads[first]!;
        if (!best || head.value.sortKey < (best.value as T).sortKey) first = i;
      }
      if (first === -1) return;
      yield heads[first]!.value as T;
      heads[first] = await iterators[first]!.next();
    }
  } finally {
    await Promise.all(iterators.map((it) => it.return?.()));
  }
}
