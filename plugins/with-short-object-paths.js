// Windows: CMake does not cap object-file paths when cross-compiling for Android, so the codegen
// objects of react-native-gesture-handler / screens end up over 260 characters and ninja fails with
// "Filename longer than 260 characters". CMAKE_OBJECT_PATH_MAX makes CMake hash long object
// directories instead. Harmless on macOS/Linux.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = 'CMAKE_OBJECT_PATH_MAX';
const BLOCK = `
        externalNativeBuild {
            cmake {
                arguments "-D${MARKER}=250"
            }
        }`;

module.exports = function withShortObjectPaths(config) {
  return withAppBuildGradle(config, (cfg) => {
    const gradle = cfg.modResults.contents;
    if (!gradle.includes(MARKER)) {
      cfg.modResults.contents = gradle.replace(/defaultConfig\s*\{/, (m) => `${m}${BLOCK}`);
    }
    return cfg;
  });
};
