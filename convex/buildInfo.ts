// Which commit's backend a deployment runs (#526). The E2E (iOS) workflow
// stamps BUILD_ID with its commit SHA right before deploying to the shared
// dev deployment, then reads it back through e2e:buildId to tell whether
// another branch has deployed over it. Every other deploy leaves it as is.
export const BUILD_ID = 'unstamped';
