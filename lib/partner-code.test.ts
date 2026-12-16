import { describe, expect, test } from 'vitest';
import { buildInviteMessage } from '../constants/links';
import { cleanPartnerCodeInput, findPartnerCodeInText } from './partner-code';

describe('partner code input', () => {
  test('pasting the whole invite message gives the code', () => {
    const message = buildInviteMessage('HK7M2QRT');
    expect(cleanPartnerCodeInput(message)).toBe('HK7M2QRT');
    expect(findPartnerCodeInText(message)).toBe('HK7M2QRT');
  });

  test('8-letter words with letters codes never use are not codes', () => {
    expect(findPartnerCodeInText('Download it here')).toBeNull();
  });

  test('typing builds the code and caps it at 8', () => {
    expect(cleanPartnerCodeInput('abc')).toBe('ABC');
    expect(cleanPartnerCodeInput('abcd2345x')).toBe('ABCD2345');
  });

  test('a code typed or pasted with a space or dash still works', () => {
    expect(cleanPartnerCodeInput('ABCD 2345')).toBe('ABCD2345');
    expect(cleanPartnerCodeInput('abcd-2345')).toBe('ABCD2345');
  });

  test('pasted text with no code falls back to its characters', () => {
    expect(cleanPartnerCodeInput("I'm using")).toBe('IMUSING');
  });
});
