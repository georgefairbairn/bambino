// Cookieless page and App Store click counts for bambinobaby.xyz (PostHog).
// No cookies, no storage: each page load gets a throwaway id that lives only in
// memory, and events never create a person profile. See /privacy/.
(function () {
  var KEY = 'phc_mvAvsgtKk252RCDUX3frrCzVDmETGN4xDTsCJovmedAj';
  var URL = 'https://us.i.posthog.com/i/v0/e/';
  if (navigator.webdriver) return; // automated browsers (crawlers, uptime checks)
  // Search and AI crawlers that run scripts name themselves in the user agent. Counted
  // as visits, they drown out the few real ones each time we ask to be indexed.
  if (
    /bot[/;)]|crawl|spider|slurp|headless|lighthouse|bingpreview|googleother|google-(inspectiontool|read-aloud)|facebookexternalhit/i.test(
      navigator.userAgent,
    )
  )
    return;
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  var id = 'web-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  var path = location.pathname;
  var pageType =
    path === '/'
      ? 'home'
      : /^\/names\/$/.test(path)
        ? 'names_hub'
        : /^\/names\/[^/]+\/$/.test(path)
          ? document.querySelector('.row')
            ? 'name_list'
            : 'name'
          : path.replace(/\//g, '') || 'other';
  var q = new URLSearchParams(location.search);

  function send(event, extra) {
    var props = {
      $process_person_profile: false,
      $current_url: location.href,
      $pathname: path,
      $host: location.host,
      $referrer: document.referrer || '$direct',
      $lib: 'bambino-web',
      page_type: pageType,
    };
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
      if (q.get(k)) props[k] = q.get(k);
    });
    for (var k in extra) props[k] = extra[k];
    try {
      fetch(URL, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: KEY, event: event, distinct_id: id, properties: props }),
      });
    } catch (e) {}
  }

  // Lets page scripts (the name game) count their own events the same way.
  window.bambinoTrack = send;
  send('$pageview', {});
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (/apps\.apple\.com|^\/app\/?$|bambinobaby\.xyz\/app/.test(href)) {
      send('app_store_click', {
        link_text: (a.textContent || '').trim().slice(0, 40),
        link_class: a.className || '',
      });
    }
  });
})();
