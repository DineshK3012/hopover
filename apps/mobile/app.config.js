// The app's config is app.json; this only changes what differs per build (docs: "Configure multiple
// app variants"). APP_VARIANT=staging (set by the staging profile in eas.json) makes a separate app,
// "Hopover Staging" with its own ID, so it installs next to a later store version and talks to the
// staging backend given in its EXPO_PUBLIC_* variables.
const STAGING = process.env.APP_VARIANT === 'staging';
const ID = STAGING ? 'app.hopover.staging' : 'app.hopover.dev';

module.exports = ({ config }) => ({
  ...config,
  name: STAGING ? 'Hopover Staging' : config.name,
  ios: { ...config.ios, bundleIdentifier: ID },
  android: { ...config.android, package: ID },
});
