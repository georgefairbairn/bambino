// Leave this run's test account with REMAINING free swipes today, through the
// dev-only Convex hook e2e:setSwipesRemaining (#502), so the swipe-limit
// checks need a swipe or two instead of 100. CONVEX_URL comes from the
// workflow (the e2e-test profile's dev deployment); output.email from
// new-account.js.
var response = http.post(CONVEX_URL + '/api/mutation', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'e2e:setSwipesRemaining',
    args: { email: output.email, remaining: Number(REMAINING) },
    format: 'json',
  }),
});
var result = json(response.body);
if (result.status !== 'success') {
  throw new Error('e2e:setSwipesRemaining failed: ' + (result.errorMessage || response.body));
}
