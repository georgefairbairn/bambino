/**
 * Reading a partner code out of whatever lands in a code box. People often
 * paste the whole invite message ("I'm using Bambino to pick a baby name…
 * enter my code to link up: ABCD2345"), so a box capped at 8 characters kept
 * "I'm usin" and showed IMUSIN (#671). These pick the code out instead.
 *
 * Same alphabet as convex/partners.ts: no I, L, O, 0 or 1. That also keeps
 * 8-letter words in the message, like DOWNLOAD, from passing as a code.
 */
const SHARE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

function isShareCode(token: string): boolean {
  return token.length === CODE_LENGTH && [...token].every((ch) => SHARE_CODE_ALPHABET.includes(ch));
}

/** The code in a pasted message, or null. The last one wins: it ends the invite. */
export function findPartnerCodeInText(text: string): string | null {
  const tokens = text.toUpperCase().split(/[^A-Z0-9]+/);
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i] ?? '';
    if (isShareCode(token)) return token;
  }
  return null;
}

/**
 * For a code box's onChangeText. Typing builds the code a character at a time;
 * a pasted message with a code in it becomes just that code. Don't give the
 * TextInput a maxLength: iOS cuts a paste to it before we see the text.
 */
export function cleanPartnerCodeInput(text: string): string {
  const looksLikeMessage = /[A-Z0-9][^A-Z0-9]+[A-Z0-9]/i.test(text.trim());
  if (looksLikeMessage) {
    const found = findPartnerCodeInText(text);
    if (found) return found;
  }
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
}
