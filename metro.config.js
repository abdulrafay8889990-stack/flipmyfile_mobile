// Expo's Metro config, plus stand-ins for native-only modules when the app is previewed on the web
// (expo start --web, used for layout checks). Android and iPhone builds are unaffected.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const WEB_SHIMS = {
  'react-native-pdf-thumbnail': path.join(__dirname, 'web-shims/native-stub.js'),
  'react-native-document-scanner-plugin': path.join(__dirname, 'web-shims/native-stub.js'),
  'expo-secure-store': path.join(__dirname, 'web-shims/secure-store.js'),
  // tslib's ES-module entry breaks under Metro's web interop; its CommonJS build works.
  tslib: path.join(__dirname, 'node_modules/tslib/tslib.js'),
};
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_SHIMS[moduleName]) return { type: 'sourceFile', filePath: WEB_SHIMS[moduleName] };
  return (resolve ?? context.resolveRequest)(context, moduleName, platform);
};
module.exports = config;
