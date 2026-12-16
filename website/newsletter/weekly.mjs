/**
 * Sends one issue of the name-ideas email to the "Name ideas" segment.
 * Used by the Friday scheduled function (../netlify/functions/newsletter-weekly.mjs)
 * and by send.mjs. An issue is never sent twice: each broadcast is named
 * name-ideas-<issue>, and a name already in Resend is skipped.
 */
import { buildIssue } from './emails.mjs';
import { FROM, REPLY_TO, resend } from './resend.mjs';

export async function sendIssue({ key, address, issue: n }) {
  if (!key || !address) throw new Error('RESEND_API_KEY and NEWSLETTER_POSTAL_ADDRESS are needed.');
  const api = resend(key);
  const name = `name-ideas-${n}`;
  const existing = await api.broadcasts();
  if ((existing.data ?? []).some((b) => b.name === name)) {
    return `Issue ${n} (${name}) was already sent. Nothing to do.`;
  }
  const segmentId = await api.segmentId();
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
  return `Sent issue ${n}: ${issue.subject} (${issue.names.join(', ')}), broadcast ${sent.id}.`;
}
