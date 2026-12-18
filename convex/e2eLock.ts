import { v } from 'convex/values';
import { internalMutation } from './_generated/server';
import { E2E_DEPLOYMENTS } from './e2e';

// A lease on the shared Convex dev deployment for CI jobs (#403). E2E (iOS),
// E2E (Android) and Convex staging all deploy their own branch's convex/ to
// the same dev deployment, so a job could otherwise swap the functions out
// from under another job's Maestro flows. scripts/e2e-convex-dev.sh takes the
// lease before it deploys and gives it back when the job ends.
//
// Jobs whose backend is the same (the git tree hash of convex/) share the
// lease, which is most PRs: they don't touch convex/. A job with a different
// backend waits until the current holders finish. Waiters queue in arrival
// order, and a job doesn't join a lease while an older job with a different
// backend is waiting, so a stream of same-backend jobs can't starve it.
//
// Leases expire on their own (a cancelled job can't always release), so a
// holder renews before each flow and a waiter renews each time it polls.
// Internal only: `npx convex run` reaches these with the dev deploy key.

/** How long a waiting job's place in the queue lasts without a poll. */
export const WAIT_TTL_MS = 3 * 60 * 1000;

function assertDevDeployment() {
  if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
    throw new Error('The E2E dev lock is off on this deployment');
  }
}

type LockRow = {
  holder: string;
  backend: string;
  state: 'held' | 'waiting';
  since: number;
  expiresAt: number;
};

const describe = (r: LockRow) => ({
  holder: r.holder,
  backend: r.backend,
  state: r.state,
  expiresAt: r.expiresAt,
});

/**
 * Take or renew the lease for `holder`, running `backend`. Returns ok: true
 * when the job may deploy and run; otherwise the job is queued (or stays
 * queued) and should poll again.
 */
export const acquire = internalMutation({
  args: { holder: v.string(), backend: v.string(), ttlMs: v.number() },
  handler: async (ctx, args) => {
    assertDevDeployment();
    const now = Date.now();
    const rows = await ctx.db.query('e2eDevLocks').collect();
    const live = [];
    for (const row of rows) {
      if (row.expiresAt <= now) await ctx.db.delete(row._id);
      else live.push(row);
    }
    const mine = live.find((r) => r.holder === args.holder);
    const others = live.filter((r) => r.holder !== args.holder);
    const mySince = mine?.since ?? now;

    // A renewal by a holder whose backend hasn't changed always succeeds.
    const renewing = mine?.state === 'held' && mine.backend === args.backend;
    const conflict = others.some((r) => r.state === 'held' && r.backend !== args.backend);
    const olderWaiter = others.some(
      (r) => r.state === 'waiting' && r.backend !== args.backend && r.since < mySince,
    );
    const ok = renewing || (!conflict && !olderWaiter);

    const fields = {
      holder: args.holder,
      backend: args.backend,
      state: ok ? ('held' as const) : ('waiting' as const),
      since: ok && !renewing ? now : mySince,
      expiresAt: now + (ok ? args.ttlMs : WAIT_TTL_MS),
    };
    if (mine) await ctx.db.replace(mine._id, fields);
    else await ctx.db.insert('e2eDevLocks', fields);
    return { ok, others: others.map(describe) };
  },
});

/** Give the lease (or a place in the queue) back. */
export const release = internalMutation({
  args: { holder: v.string() },
  handler: async (ctx, args) => {
    assertDevDeployment();
    const rows = await ctx.db
      .query('e2eDevLocks')
      .withIndex('by_holder', (q) => q.eq('holder', args.holder))
      .collect();
    for (const row of rows) await ctx.db.delete(row._id);
    return rows.length;
  },
});
