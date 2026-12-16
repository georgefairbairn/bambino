/**
 * The weekly name-ideas email from inside the app (#682). The website's
 * Netlify function does the work (website/netlify/functions/newsletter-app.mjs):
 * it checks the Clerk sign-in token and adds or removes the account's verified
 * email in Resend, which stays the source of truth (an unsubscribe link in an
 * email shows here as off).
 */
export const NAME_IDEAS_URL = 'https://bambinobaby.xyz/api/newsletter/app';

export type NameIdeasSource = 'app-onboarding' | 'app-settings';

type GetToken = (opts: { template: string }) => Promise<string | null>;

async function call(getToken: GetToken, init?: { subscribed: boolean; source: NameIdeasSource }) {
  const token = await getToken({ template: 'convex' });
  if (!token) throw new Error('Not signed in');
  const res = await fetch(NAME_IDEAS_URL, {
    method: init ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(init ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init ? JSON.stringify(init) : undefined,
  });
  if (!res.ok) throw new Error(`Name ideas email: ${res.status}`);
  const data = (await res.json()) as { subscribed?: boolean };
  return data.subscribed === true;
}

export const getNameIdeasSubscribed = (getToken: GetToken) => call(getToken);

export const setNameIdeasSubscribed = (
  getToken: GetToken,
  subscribed: boolean,
  source: NameIdeasSource,
) => call(getToken, { subscribed, source });
