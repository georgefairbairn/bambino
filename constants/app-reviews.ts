/**
 * Real 5-star App Store reviews, quoted word for word (a whole sentence or
 * the whole review, never reworded). Source: App Store Connect, Jul-Aug 2026.
 * Only add genuine reviews: never paraphrase or invent one.
 */
export interface AppReview {
  author: string;
  text: string;
}

export const APP_REVIEWS: AppReview[] = [
  {
    author: 'BellaK22',
    text: 'Really easy to use, a great selection of names with helpful filters & a fun way to find a match with your partner',
  },
  {
    author: 'NCJACKS1',
    text: 'The matching feature made choosing names so much more fun and stopped us endlessly sending lists back and forth.',
  },
  {
    author: 'bodger66',
    text: 'So many choices of names and love the fact that I can share with my partner in such a simple way.',
  },
  {
    author: 'pingerpleasemary',
    text: 'It’s also great fun swiping through the names and learning about the origins.',
  },
  {
    author: 'Goose91094',
    text: 'Super clean app and easy to use. I love the filters on origin of names so you can tweak the names to your preference!',
  },
];
