# FlipMyFile Mobile

Offline file tools for Android and iPhone (Expo / React Native). Files are processed on the phone;
the network is used only for sign-in and the licence check against `api.flipmyfile.space`.

## Develop
```bash
npm install
npm test            # licence + PDF engine tests
npm run typecheck
npx expo prebuild -p android --clean   # native modules: no Expo Go
npx expo run:android
```
Point a dev build at a local backend with `FMF_API_URL=http://10.0.2.2:4000 FMF_SITE_URL=http://10.0.2.2:5173`.

## Two channels
- `APP_CHANNEL=web`: the APK on flipmyfile.space/mobile. The locked screen links to pricing.
- `APP_CHANNEL=store` (default): Google Play / App Store. Sign-in only, no prices or purchase links.

## Release builds
**Android APK (website), on Windows:**
```powershell
$env:APP_CHANNEL='web'; npx expo prebuild -p android --clean
cd android; .\gradlew.bat assembleRelease     # app\build\outputs\apk\release\app-release.apk
```
**Android AAB (Play Store):** same with `$env:APP_CHANNEL='store'` and `.\gradlew.bat bundleRelease`.

Release signing reads `FMF_UPLOAD_*` from `%USERPROFILE%\.gradle\gradle.properties`; the keystore is
`%USERPROFILE%\.fmf-keys\android-upload.jks`. **Never commit either.** Back the keystore up: Play needs
the same upload key for every update.

**iPhone:** needs an Apple Developer account and EAS (cloud Mac):
```bash
npm i -g eas-cli
eas login
eas build -p ios --profile store
eas submit -p ios --profile store
```

## Tool list
`src/tools/registry.json` is exported from the web repo so names and options match the website:
```bash
cd ../flipmyfile && npx tsx packages/shared/scripts/export-mobile-registry.ts ../flipmyfile_mobile/src/tools/registry.json
```

Store texts and privacy answers: [store/listing.md](store/listing.md).
