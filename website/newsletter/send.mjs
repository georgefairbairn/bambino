#!/usr/bin/env node
/**
 * Sends this week's name-ideas email to everyone in the Resend "Name ideas"
 * segment. Run by .github/workflows/newsletter.yml every Monday.
 *
 *   node website/newsletter/send.mjs              send this week's issue
 *   node website/newsletter/send.mjs --dry-run    write it to website/newsletter/preview/ instead
 *   node website/newsletter/send.mjs --issue=3    a specific issue (with or without --dry-run)
 *   node website/newsletter/send.mjs --setup      create the segment and consent properties only
 *
 * Needs RESEND_API_KEY and NEWSLETTER_POSTAL_ADDRESS (CASL: every email
 * carries a postal address). An issue is never sent twice: each broadcast is
 * named name-ideas-<issue>, and a name already in Resend is skipped.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildIssue, issueNumber } from './emails.mjs';
import { FROM, REPLY_TO, resend } from './resend.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  }),
);
const n = args.issue != null ? Number(args.issue) : issueNumber();
const address =
  process.env.NEWSLETTER_POSTAL_ADDRESS || (args['dry-run'] ? '[POSTAL ADDRESS]' : '');

if (args['dry-run']) {
  const issue = buildIssue(n, { address });
  mkdirSync('website/newsletter/preview', { recursive: true });
  writeFileSync(`website/newsletter/preview/issue-${n}.html`, issue.html);
  writeFileSync(`website/newsletter/preview/issue-${n}.txt`, `Subject: ${issue.subject}\n\n${issue.text}`);
  console.log(`Issue ${n}: ${issue.subject} (${issue.names.join(', ')})`);
  console.log(`\nSubject: ${issue.subject}\nPreview: ${issue.previewText}\n\n${issue.text}`);
  process.exit(0);
}

const key = process.env.RESEND_API_KEY;
if (!key || !address) {
  console.error('RESEND_API_KEY and NEWSLETTER_POSTAL_ADDRESS are both needed to send.');
  process.exit(1);
}
const api = resend(key);
await api.ensureProperties();
const segmentId = await api.segmentId();
if (args.setup) {
  console.log(`Set up: segment ${segmentId} and consent properties are in place.`);
  process.exit(0);
}

const name = `name-ideas-${n}`;
const existing = await api.broadcasts();
if ((existing.data ?? []).some((b) => b.name === name)) {
  console.log(`Issue ${n} (${name}) was already sent. Nothing to do.`);
  process.exit(0);
}

const issue = buildIssue(n, { address });
const sent = await api.createBroadcast({
  name,
  segment_id: segmentId,
  from: FROM,
  reply_to: REPLY_TO,
  subject: issue.subject,
  html: issue.html,
  text: issue.text,
  send: true,
});
console.log(`Sent issue ${n}: ${issue.subject} (${issue.names.join(', ')}), broadcast ${sent.id}.`);
