// Link the signed-in test account to a partner "Sam" through the dev-only
// Convex hook e2e:linkTestPartner (#674), which leaves the partner-linked
// screen pending. EMAIL is read off the Settings screen; FREE drops Premium.
var response = http.post(CONVEX_URL + '/api/mutation', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'e2e:linkTestPartner',
    args: { email: EMAIL, free: FREE === 'true' },
    format: 'json',
  }),
});
var result = json(response.body);
if (result.status !== 'success') {
  throw new Error('e2e:linkTestPartner failed: ' + (result.errorMessage || response.body));
}
