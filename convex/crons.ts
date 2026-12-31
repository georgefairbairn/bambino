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

// "Your partner liked new names" (#968). One run a day per part of the world,
// at an hour that is daytime across it, in summer and winter.
crons.daily(
  'partner nudge: US and Canada', // noon Pacific, 3 PM Eastern (1 PM and 4 PM in summer)
  { hourUTC: 20, minuteUTC: 0 },
  internal.partnerNudge.run,
  { region: 'americas' },
);
crons.daily(
  'partner nudge: Australia', // 4 PM Perth, 6 PM Sydney (7 PM in summer)
  { hourUTC: 8, minuteUTC: 0 },
  internal.partnerNudge.run,
  { region: 'australia' },
);
crons.daily(
  'partner nudge: UK and Ireland', // 6 PM (7 PM in summer)
  { hourUTC: 18, minuteUTC: 0 },
  internal.partnerNudge.run,
  { region: 'uk' },
);

export default crons;
