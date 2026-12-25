import { describe, expect, it } from 'vitest';
import { ConvexError } from 'convex/values';
import { convexErrorTags, decodeConvexError, isPartnerCodeError } from './convex-errors';

const REDACTED =
  '[CONVEX M(partners:linkPartner)] [Request ID: 1facaa59610dde35] Server Error\n  Called by client';

describe('convexErrorTags', () => {
  it('marks a redacted plain error as unexpected', () => {
    expect(convexErrorTags(REDACTED, 'Error')).toEqual({
      source: 'convex',
      'convex.function': 'partners:linkPartner',
      'convex.type': 'mutation',
      'convex.unexpected': 'true',
      'convex.request_id': '1facaa59610dde35',
    });
  });

  it('marks a ConvexError as expected even though production redacts its message', () => {
    expect(convexErrorTags(REDACTED, 'ConvexError')?.['convex.unexpected']).toBe('false');
  });

  it('ignores errors that did not come from Convex', () => {
    expect(convexErrorTags('The network connection was lost.', 'Error')).toBeNull();
    expect(convexErrorTags(undefined)).toBeNull();
  });
});

describe('isPartnerCodeError', () => {
  it('is true for a code nobody has', () => {
    const err = new ConvexError({ code: 'CODE_NOT_FOUND', message: 'No one has that code.' });
    expect(isPartnerCodeError(decodeConvexError(err, 'fallback').code)).toBe(true);
  });

  it('is false for failures that are ours', () => {
    expect(isPartnerCodeError('SHARE_CODE_GENERATION_FAILED')).toBe(false);
    expect(isPartnerCodeError('USER_NOT_FOUND')).toBe(false);
    expect(isPartnerCodeError(decodeConvexError(new Error(REDACTED), 'fallback').code)).toBe(false);
  });
});
