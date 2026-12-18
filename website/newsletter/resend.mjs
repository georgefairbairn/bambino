/**
 * The few Resend API calls the weekly name-ideas email needs. Shared by the
 * signup function (website/netlify/functions/newsletter.mjs) and the weekly
 * send (website/newsletter/send.mjs). Docs: https://resend.com/docs/api-reference
 */

export const SEGMENT_NAME = 'Name ideas';
// People waiting for the Android app (bambinobaby.xyz/android/). They get one
// email with the Google Play link, then leave this segment (see README).
export const ANDROID_SEGMENT_NAME = 'Android waitlist';
// Sent from the news. subdomain so bulk mail can't hurt hello@'s reputation;
// replies still go to hello@.
export const FROM = 'Bambino <hello@news.bambinobaby.xyz>';
export const REPLY_TO = 'hello@bambinobaby.xyz';

// Consent record kept on each contact (CASL: we must be able to show how and
// when each person agreed). Created once by ensureProperties().
export const PROPERTIES = {
  consent_at: 'string', // ISO time they submitted the form
  confirmed_at: 'string', // ISO time they tapped the confirm link
  consent_source: 'string', // where the form was, e.g. "name:margot" or "home"
  consent_wording: 'string', // the version of the form text they saw
};

export function resend(apiKey) {
  async function call(method, path, body, tries = 3) {
    const res = await fetch(`https://api.resend.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    // Resend allows a couple of requests a second; wait and retry when it says so.
    if (res.status === 429 && tries > 1) {
      await new Promise((r) => setTimeout(r, 1100));
      return call(method, path, body, tries - 1);
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { message: text };
    }
    if (!res.ok) {
      const err = new Error(`Resend ${method} ${path}: ${res.status} ${data?.message ?? text}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  return {
    call,

    /** A segment's id ("Name ideas" by default), creating it the first time. */
    async segmentId(name = SEGMENT_NAME) {
      const list = await call('GET', '/segments');
      const found = list.data.find((s) => s.name === name);
      if (found) return found.id;
      return (await call('POST', '/segments', { name })).id;
    },

    /** Creates the consent properties if they don't exist yet. */
    async ensureProperties() {
      const list = await call('GET', '/contact-properties');
      const have = new Set((list.data ?? []).map((p) => p.key));
      for (const [key, type] of Object.entries(PROPERTIES)) {
        if (!have.has(key)) await call('POST', '/contact-properties', { key, type });
      }
    },

    /** Adds or re-subscribes a confirmed contact, with its consent record. */
    async subscribe(email, properties, segmentId) {
      try {
        await call('POST', '/contacts', {
          email,
          unsubscribed: false,
          properties,
          segments: [{ id: segmentId }],
        });
      } catch (err) {
        // Already a contact (signed up before, or unsubscribed and back again).
        if (err.status !== 409 && err.status !== 422) throw err;
        await call('PATCH', `/contacts/${encodeURIComponent(email)}`, {
          unsubscribed: false,
          properties,
        });
        await call('POST', `/contacts/${encodeURIComponent(email)}/segments/${segmentId}`);
      }
    },

    /**
     * Adds a confirmed contact to another segment (the Android waitlist)
     * without touching an existing contact's name-ideas state: a person who
     * unsubscribed from the weekly email stays unsubscribed from it.
     */
    async addToSegment(email, properties, segmentId) {
      try {
        await call('POST', '/contacts', {
          email,
          unsubscribed: false,
          properties,
          segments: [{ id: segmentId }],
        });
      } catch (err) {
        if (err.status !== 409 && err.status !== 422) throw err;
        await call('POST', `/contacts/${encodeURIComponent(email)}/segments/${segmentId}`);
      }
    },

    /** Whether this address currently gets the email (a contact, not unsubscribed). */
    async isSubscribed(email) {
      try {
        const c = await call('GET', `/contacts/${encodeURIComponent(email)}`);
        return c?.unsubscribed === false;
      } catch (err) {
        if (err.status === 404) return false;
        throw err;
      }
    },

    /** Stops the email for this address; a no-op if they were never a contact. */
    async unsubscribe(email) {
      try {
        await call('PATCH', `/contacts/${encodeURIComponent(email)}`, { unsubscribed: true });
      } catch (err) {
        if (err.status !== 404) throw err;
      }
    },

    sendEmail: (email) => call('POST', '/emails', email),

    broadcasts: () => call('GET', '/broadcasts'),

    createBroadcast: (broadcast) => call('POST', '/broadcasts', broadcast),
  };
}
