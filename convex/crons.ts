import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();

// Smarter swipe queue (#145): refresh per-name like rates and the content
// taste prior from the week's swipes. Monday 10:30 UTC, a quiet hour.
crons.weekly(
  'rebuild swipe queue model',
  { dayOfWeek: 'monday', hourUTC: 10, minuteUTC: 30 },
  internal.recommender.rebuildModel,
);

export default crons;
