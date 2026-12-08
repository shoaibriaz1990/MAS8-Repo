# Android APK and iOS TestFlight builds

The web app in `public/` is wrapped with [Capacitor 9](https://capacitorjs.com/) into real
Android (`android/`) and iOS (`ios/`) projects. In the native apps, Capacitor's native HTTP
sends requests straight to Maximo, so there are no CORS problems and no proxy is needed.

- App ID / bundle ID: `com.mas8.maximomobile` (change it **before** your first TestFlight or
  Play upload: in `capacitor.config.json`, `android/app/build.gradle` (`namespace`,
  `applicationId`) and the Xcode project's *Bundle Identifier*).
- App name: **Maximo Mobile**. The icon and splash come from `assets/`. Run `npm run assets` after
  you change them.

## Builds on GitHub (no Mac needed)

The workflow `.github/workflows/mobile-build.yml` runs on every push that changes `mobile-app/`.

| Job | Output |
| --- | --- |
| Android APK | **maximo-mobile-debug-apk** artifact: install it on any Android phone (allow "install unknown apps") |
| Android release | Signed APK + AAB, only when the keystore secrets below are set |
| iOS build | Simulator build to check the project compiles |
| iOS TestFlight | Run the workflow by hand (*Actions > Mobile builds > Run workflow*) with **Upload to TestFlight** ticked |

To get the APK, open the latest *Mobile builds* run in the Actions tab and download the artifact
at the bottom of the page. The artifact is a zip that holds `app-debug.apk`.

### Android signing (optional, for Play Store / a stable signed APK)

Create a keystore once and keep it safe. You can never change the key of a Play app:

```bash
keytool -genkeypair -v -keystore maximo-release.keystore -alias maximo \
  -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 maximo-release.keystore   # macOS: base64 -i maximo-release.keystore
```

Add these repository secrets (*Settings > Secrets and variables > Actions*):

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | the base64 text from above |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | `maximo` (or your alias) |
| `ANDROID_KEY_PASSWORD` | key password |

Upload the `.aab` to Google Play Console > *Testing > Internal testing*.

### iOS TestFlight

You need an Apple Developer Program membership ($99/year).

1. In [App Store Connect](https://appstoreconnect.apple.com), create the app (*Apps > + > New App*)
   with bundle ID `com.mas8.maximomobile` (register it under *Certificates, IDs & Profiles >
   Identifiers* first if it isn't listed).
2. Create an API key: *Users and Access > Integrations > App Store Connect API > Team Keys*,
   role **Admin** (needed so the build can create the signing certificate and profile).
   Download the `.p8` file. You can download it only once.
3. Add these repository secrets:

| Secret | Value |
| --- | --- |
| `APPLE_TEAM_ID` | 10-character Team ID (*Membership details* in the developer portal) |
| `APPSTORE_API_KEY_ID` | Key ID of the API key |
| `APPSTORE_API_ISSUER_ID` | Issuer ID shown above the keys list |
| `APPSTORE_API_PRIVATE_KEY` | Full contents of the `.p8` file, including the BEGIN/END lines |

4. Run *Actions > Mobile builds > Run workflow* with **Upload to TestFlight** ticked. The build
   number is the workflow run number. When processing is done, the build shows up in App Store
   Connect > *TestFlight*. Add internal testers right away. External testers need a short Beta
   App Review the first time.

iOS blocks plain `http://` servers. Your Maximo URL must use `https://` in the iOS app.

## Building on your own machine

Requirements (Capacitor 9): Node 24+, Android Studio 2026.1.4+ (JDK 21 is included), and for iOS
a Mac with Xcode 27+.

```bash
cd mobile-app
npm install
npm run android     # syncs web files and opens Android Studio > Run
npm run ios         # syncs web files and opens Xcode > pick your team > Run / Product > Archive
npm run build:apk   # command-line debug APK: android/app/build/outputs/apk/debug/app-debug.apk
```

After any change in `public/`, run `npx cap sync` (the `android`/`ios` scripts do this for you).
