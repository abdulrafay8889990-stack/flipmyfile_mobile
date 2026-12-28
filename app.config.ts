import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Two builds from one codebase:
 *  - APP_CHANNEL=store (default): Play Store / App Store. Sign-in only: no prices, no purchase
 *    links (Apple 3.1.3(b) multiplatform services, Google Play consumption-only apps).
 *  - APP_CHANNEL=web: the APK downloaded from flipmyfile.space; may link to the pricing page.
 * FMF_API_URL / FMF_SITE_URL point a development build at a local server.
 */
const channel = process.env.APP_CHANNEL === 'web' ? 'web' : 'store';
const VERSION = '1.1.3';
const BRAND = '#EF3E36';
const NIGHT = '#120D10';
const LOCAL_API = (process.env.FMF_API_URL ?? '').startsWith('http://');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'FlipMyFile',
  slug: 'flipmyfile',
  version: VERSION,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'flipmyfile',
  userInterfaceStyle: 'automatic',
  ios: {
    ...config.ios,
    bundleIdentifier: 'space.flipmyfile.app',
    buildNumber: '1',
    supportsTablet: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    ...config.android,
    package: 'space.flipmyfile.app',
    versionCode: 5,
    adaptiveIcon: {
      backgroundColor: BRAND,
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Files are processed on the phone; the network is only for sign-in and licence checks.
    permissions: ['android.permission.CAMERA', 'android.permission.INTERNET'],
    // Android App Links: the password-reset and invite emails' links open the app's reset screen
    // (verified by https://flipmyfile.space/.well-known/assetlinks.json).
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: ['flipmyfile.space', 'www.flipmyfile.space'].map((host) => ({ scheme: 'https', host, pathPrefix: '/account/reset' })),
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'],
  },
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: [
    'expo-router',
    // Static mark on the night background; src/brand/Splash.tsx takes over at the same spot and animates it.
    ['expo-splash-screen', { backgroundColor: NIGHT, image: './assets/images/splash-icon.png', imageWidth: 96, dark: { backgroundColor: NIGHT, image: './assets/images/splash-icon.png' } }],
    ['expo-camera', { cameraPermission: 'FlipMyFile uses the camera to scan documents and QR codes. Photos stay on your phone.', recordAudioAndroid: false }],
    ['expo-image-picker', { photosPermission: 'FlipMyFile opens the photos you choose to convert them. They stay on your phone.', cameraPermission: 'FlipMyFile uses the camera to take photos for your PDFs.' }],
    ['expo-media-library', { savePhotosPermission: 'FlipMyFile saves your converted images to your photos when you ask it to.', isAccessMediaLocationEnabled: false }],
    ['react-native-document-scanner-plugin', { cameraPermission: 'FlipMyFile uses the camera to scan documents. Scans stay on your phone.' }],
    'expo-secure-store',
    'expo-sharing',
    // Plain HTTP is only allowed for a test build pointed at a local backend (FMF_API_URL=http://10.0.2.2:4000).
    ['expo-build-properties', { android: { enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true, usesCleartextTraffic: LOCAL_API } }],
    './plugins/with-release-signing',
    './plugins/with-short-object-paths',
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    channel,
    brand: BRAND,
    apiUrl: process.env.FMF_API_URL ?? 'https://api.flipmyfile.space',
    siteUrl: process.env.FMF_SITE_URL ?? 'https://flipmyfile.space',
  },
});
