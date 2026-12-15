// Monday send of the name-ideas email (issue #612): 15:00 UTC, 7 AM Vancouver
// (8 AM in summer). Runs only on the published production deploy, and only
// when NEWSLETTER_SEND=on is set in the Netlify environment, alongside
// RESEND_API_KEY and NEWSLETTER_POSTAL_ADDRESS. It lives on Netlify rather than
// in GitHub Actions so its keys sit in one place with the signup function's.
import { issueNumber } from '../../newsletter/emails.mjs';
import { sendIssue } from '../../newsletter/weekly.mjs';

export default async () => {
  if (process.env.NEWSLETTER_SEND !== 'on') {
    console.log('NEWSLETTER_SEND is not on; nothing sent.');
    return;
  }
  const result = await sendIssue({
    key: process.env.RESEND_API_KEY,
    address: process.env.NEWSLETTER_POSTAL_ADDRESS,
    issue: issueNumber(),
  });
  console.log(result);
};

export const config = { schedule: '0 15 * * 1' };
