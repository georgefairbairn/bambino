// bambinobaby.xyz/app: the link in partner invites, the share kit and flyers.
// Android phones go to the Android waitlist page (/android/) until Bambino is
// on Google Play; everyone else goes to the App Store, as before. Once the
// Play listing is live, point Android at it here (issue #623).

const APP_STORE =
  'https://apps.apple.com/app/apple-store/id6773164657?pt=128900222&ct=share-kit&mt=8';

export default (request) => {
  const ua = request.headers.get('user-agent') ?? '';
  const target = /android/i.test(ua) ? '/android/' : APP_STORE;
  return new Response(null, {
    status: 302,
    headers: { Location: target, 'Cache-Control': 'no-store', Vary: 'User-Agent' },
  });
};

export const config = { path: '/app' };
