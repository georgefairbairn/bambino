/**
 * Accent folding for names (#697). A name's `name` is its plain spelling (the
 * key data sources match on) and `displayName`, when set, is the proper
 * spelling with accents. Folding either gives the same key.
 */
export function foldName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** What the app shows for a name: its accented spelling when there is one. */
export function nameLabel(n: { name: string; displayName?: string }): string {
  return n.displayName ?? n.name;
}
