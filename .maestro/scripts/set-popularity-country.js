// Set the signed-in test account's popularity country through the dev-only
// Convex hook e2e:setPopularityCountry (#534). EMAIL is read off the Settings
// screen; CONVEX_URL comes from the workflow.
var response = http.post(CONVEX_URL + '/api/mutation', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'e2e:setPopularityCountry',
    args: { email: EMAIL, country: COUNTRY },
    format: 'json',
  }),
});
var result = json(response.body);
if (result.status !== 'success') {
  throw new Error('e2e:setPopularityCountry failed: ' + (result.errorMessage || response.body));
}
