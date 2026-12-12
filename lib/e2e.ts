/**
 * True only in the `e2e-test` EAS build profile (simulator builds that the
 * Maestro end-to-end tests drive). Use it sparingly, and only to switch off
 * OS behaviour that automation can't reach, never to change what users see.
 */
export const IS_E2E_BUILD = process.env.EXPO_PUBLIC_E2E === '1';
