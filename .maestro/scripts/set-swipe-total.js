// Make this run's test account look as if it has swiped TOTAL names, through
// the dev-only Convex hook e2e:setSwipeTotal (#823), so the partner invite
// around swipe 40 needs one swipe. output.email comes from new-account.js.
var response = http.post(CONVEX_URL + '/api/mutation', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'e2e:setSwipeTotal',
    args: { email: output.email, total: Number(TOTAL) },
    format: 'json',
  }),
});
var result = json(response.body);
if (result.status !== 'success') {
  throw new Error('e2e:setSwipeTotal failed: ' + (result.errorMessage || response.body));
}
