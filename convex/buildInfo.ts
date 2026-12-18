// Which backend a deployment runs (#526, #403). The CI jobs that share the dev
// deployment (E2E and Convex staging, via scripts/e2e-convex-dev.sh) stamp
// BUILD_ID with the git tree hash of convex/ right before deploying, then read
// it back through e2e:buildId to tell whether another branch with different
// backend code has deployed over it. Every other deploy leaves it as is.
export const BUILD_ID = 'unstamped';
