// Put NAME at the top of the signed-in test account's deck through the
// dev-only Convex hook e2e:showNameFirst, for a screenshot of that card.
// EMAIL is read off the Settings screen (screenshot flows don't share the
// core journey's output); CONVEX_URL comes from the workflow.
var response = http.post(CONVEX_URL + '/api/mutation', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'e2e:showNameFirst',
    args: { email: EMAIL, name: NAME },
    format: 'json',
  }),
});
var result = json(response.body);
if (result.status !== 'success') {
  // "Could not find public function" means the shared dev deployment holds
  // another branch's functions: Convex staging on a later push to another PR
  // redeployed it after this PR's staging run.
  throw new Error('e2e:showNameFirst failed: ' + (result.errorMessage || response.body));
}
