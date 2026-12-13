// Give this run's account a linked partner, Premium and a list of matches,
// through the dev-only Convex hook e2e:seedStoreScreenshots, for the App Store
// screenshots in screenshots/app-store.yml. The account's email comes from the
// Settings screen (copyTextFrom), since each flow runs on its own.
var email = maestro.copiedText;
var response = http.post(CONVEX_URL + '/api/mutation', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'e2e:seedStoreScreenshots',
    args: { email: email },
    format: 'json',
  }),
});
var result = json(response.body);
if (result.status !== 'success') {
  throw new Error('e2e:seedStoreScreenshots failed: ' + (result.errorMessage || response.body));
}
