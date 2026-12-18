// The store account's partner, Sam, likes LIKES (comma-separated) and
// proposes PROPOSE with MESSAGE, through the dev-only Convex hook
// e2e:seedStoreTwoPlayer, for the two-player App Store screenshots in
// screenshots/app-store.yml. EMAIL is read off the Settings screen.
var response = http.post(CONVEX_URL + '/api/mutation', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'e2e:seedStoreTwoPlayer',
    args: { email: EMAIL, partnerLikes: LIKES.split(','), proposeName: PROPOSE, message: MESSAGE },
    format: 'json',
  }),
});
var result = json(response.body);
if (result.status !== 'success') {
  throw new Error('e2e:seedStoreTwoPlayer failed: ' + (result.errorMessage || response.body));
}
