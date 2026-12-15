/**
 * The signup form for the weekly name-ideas email and its small pages
 * (check your inbox, confirm, confirmed, link expired). George picked the
 * placements on 2026-12-15: under every name and list page, and a homepage
 * section (issue #612).
 *
 * The form only appears when the site is built with NEWSLETTER=on (a Netlify
 * environment variable), so it can stay hidden until Resend is set up.
 */

export const NEWSLETTER_ON = process.env.NEWSLETTER === 'on';

// Bump when the form's words change, so each contact's consent record says
// which version they agreed to.
export const WORDING = 'v1-2026-12';

const HEADING = 'Five name ideas every Monday';
const TEXT =
  'A short email with five baby names, what they mean and how popular they are in the US, UK and Australia.';
const SMALL =
  'From Bambino (bambinobaby.xyz). We’ll email you a link to confirm. Unsubscribe any time. <a href="/privacy/">Privacy</a>';

/**
 * The form. `variant` is "card" (name and list pages) or "home" (homepage
 * section); `source` is recorded with their consent, e.g. "name:margot".
 */
export function signupForm({ variant, source, esc }) {
  if (!NEWSLETTER_ON) return '';
  const id = `nl-${variant}`;
  const inner = `<form class="nl-form" method="post" action="/api/newsletter/subscribe">
        <input type="hidden" name="source" value="${esc(source)}">
        <label class="nl-label" for="${id}">Email</label>
        <div class="nl-row">
          <input id="${id}" class="nl-input" type="email" name="email" autocomplete="email" placeholder="you@example.com" required>
          <button class="nl-button" type="submit">Subscribe</button>
        </div>
        <div class="nl-trap" aria-hidden="true"><label>Leave this empty <input type="text" name="company" tabindex="-1" autocomplete="off"></label></div>
        <p class="nl-small">${SMALL}</p>
        <p class="nl-done" role="status" hidden></p>
      </form>`;
  if (variant === 'home') {
    return `<section class="nl-home" aria-labelledby="nl-home-title">
  <div class="wrap">
    <p class="nl-eyebrow">Not ready to download?</p>
    <h2 class="section-title" id="nl-home-title">Get five name ideas every Monday</h2>
    <p class="nl-text">Five baby names, what they mean and how popular they are. Swipe the ones you like with your partner when you’re ready.</p>
    ${inner}
  </div>
</section>
<script src="/newsletter.js" defer></script>`;
  }
  return `<aside class="nl-card" aria-labelledby="nl-card-title">
        <h2 id="nl-card-title">${HEADING}</h2>
        <p class="nl-text">${TEXT}</p>
        ${inner}
      </aside>
      <script src="/newsletter.js" defer></script>`;
}

/** The pages the form and the confirm link lead to (not in the sitemap). */
export function writeNewsletterPages({ layout, write }) {
  if (!NEWSLETTER_ON) return;
  const page = (path, title, body) =>
    write(
      path,
      layout({
        title: `${title} | Bambino`,
        description: 'The weekly name-ideas email from Bambino.',
        path: `/${path}/`,
        body: `    <article class="wrap nl-page">\n${body}\n    </article>`,
        noindex: true,
      }),
      { sitemap: false },
    );

  page(
    'newsletter/check-email',
    'Check your inbox',
    `      <h1>Nearly done</h1>
      <p>We’ve sent you an email with a link. Tap it to confirm, and your first name ideas arrive next Monday.</p>
      <p class="nl-small">Nothing there after a few minutes? Check your spam folder, or try again from any name page.</p>`,
  );
  page(
    'newsletter/confirm',
    'Confirm your email',
    `      <h1>Confirm your email</h1>
      <p>Press the button to start getting five name ideas every Monday.</p>
      <form class="nl-confirm" method="post" action="/api/newsletter/confirm">
        <input type="hidden" name="t" value="">
        <button class="nl-button" type="submit">Confirm</button>
      </form>
      <script src="/newsletter.js" defer></script>`,
  );
  page(
    'newsletter/confirmed',
    'You’re subscribed',
    `      <h1>You’re subscribed</h1>
      <p>Your first five name ideas arrive next Monday. Each email has an unsubscribe link at the bottom.</p>
      <p><a href="/names/">Browse baby names</a> in the meantime, or swipe through them with your partner in the app.</p>`,
  );
  page(
    'newsletter/expired',
    'That link has expired',
    `      <h1>That link didn’t work</h1>
      <p>Confirm links last 7 days. Sign up again from any <a href="/names/">name page</a> and we’ll send a fresh one.</p>`,
  );
}
