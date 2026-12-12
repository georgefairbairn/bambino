// e2e builds only (#370): lets RevenueCat run against its Test Store in a
// Release simulator build, so Maestro can drive purchases without Apple's
// payment sheet or a sandbox account.
//
// The SDK closes the app when it sees a Test Store key in a Release build, a
// guard against shipping one. It checks with `#if !DEBUG` inside the
// RevenueCat pod, so this defines DEBUG for that pod alone. Newer SDKs offer
// dangerousSettings.forceAllowTestStoreInReleaseBuilds instead; switch to
// that once react-native-purchases is on 11.1 or later.
//
// app.config.ts applies this only when EXPO_PUBLIC_E2E is 1, which only the
// e2e-test profile in eas.json sets, and refuses it for production.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = '# with-e2e-test-store';
const SNIPPET = `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      next unless target.name == 'RevenueCat'
      target.build_configurations.each do |build_config|
        build_config.build_settings['SWIFT_ACTIVE_COMPILATION_CONDITIONS'] = '$(inherited) DEBUG'
      end
    end
`;

module.exports = function withE2ETestStore(config) {
  return withDangerousMod(config, [
    'ios',
    (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfile, 'utf8');
      if (!contents.includes(MARKER)) {
        const anchor = 'post_install do |installer|';
        if (!contents.includes(anchor)) {
          throw new Error('with-e2e-test-store: no post_install block in the Podfile');
        }
        contents = contents.replace(anchor, anchor + SNIPPET);
        fs.writeFileSync(podfile, contents);
      }
      return cfg;
    },
  ]);
};
