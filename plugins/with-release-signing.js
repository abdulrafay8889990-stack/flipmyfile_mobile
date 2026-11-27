// Signs Android release builds with the upload key, read from Gradle properties kept OUTSIDE the
// repo (%USERPROFILE%\.gradle\gradle.properties):
//   FMF_UPLOAD_STORE_FILE=C:/Users/<you>/.fmf-keys/android-upload.jks
//   FMF_UPLOAD_STORE_PASSWORD=...
//   FMF_UPLOAD_KEY_ALIAS=flipmyfile-upload
//   FMF_UPLOAD_KEY_PASSWORD=...
// Without them, release builds fall back to the debug key (fine for testing, refused by stores).
const { withAppBuildGradle } = require('expo/config-plugins');

const SIGNING = `
        release {
            if (project.hasProperty('FMF_UPLOAD_STORE_FILE')) {
                storeFile file(FMF_UPLOAD_STORE_FILE)
                storePassword FMF_UPLOAD_STORE_PASSWORD
                keyAlias FMF_UPLOAD_KEY_ALIAS
                keyPassword FMF_UPLOAD_KEY_PASSWORD
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents;
    if (!gradle.includes('FMF_UPLOAD_STORE_FILE')) {
      gradle = gradle.replace(/signingConfigs\s*\{/, (m) => `${m}${SIGNING}`);
      // In buildTypes.release, use the upload key when it is configured.
      gradle = gradle.replace(
        /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
        "$1signingConfig project.hasProperty('FMF_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
      );
    }
    cfg.modResults.contents = gradle;
    return cfg;
  });
};
