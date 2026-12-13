import { describe, expect, it } from 'vitest';
import { isChosenClerkPhoto } from './validation';

const clerkUrl = (payload: object) =>
  `https://img.clerk.com/${btoa(JSON.stringify(payload)).replace(/=+$/, '')}`;

describe('isChosenClerkPhoto', () => {
  it('accepts an uploaded or SSO photo', () => {
    expect(isChosenClerkPhoto(clerkUrl({ type: 'proxy', src: 'https://images.clerk.dev/x' }))).toBe(
      true,
    );
  });

  it("rejects Clerk's generated default avatar", () => {
    expect(isChosenClerkPhoto(clerkUrl({ type: 'default', iid: 'ins_1', rid: 'user_1' }))).toBe(
      false,
    );
  });

  it('rejects missing, non-Clerk and unreadable URLs', () => {
    expect(isChosenClerkPhoto(undefined)).toBe(false);
    expect(isChosenClerkPhoto('https://example.com/a.png')).toBe(false);
    expect(isChosenClerkPhoto('https://img.clerk.com/not-base64!!')).toBe(false);
  });
});
