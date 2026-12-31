# iPhone and Android apps

The iPhone app (`ios/`) and Android app (`android/`) wrap the same source as the web app with [Capacitor](https://capacitorjs.com). Training data stays in each app's own storage. The web app at GitHub Pages keeps working and is separate: move data with **Save Data** there and **I have a backup from another phone** in the new app.

## What GitHub builds

**Actions → iOS and Android apps** runs on pull requests that touch the apps, or by hand.

| Download | Use |
| --- | --- |
| `iphone-unsigned-ipa` | Proves the iPhone app compiles. Apple does not install or accept it until it is signed. |
| `iphone-screenshot` | The app running in an iPhone simulator. |
| `android-test-apk` | Install directly on an Android phone to try the app. |
| `android-unsigned-bundle` | Proves the Play bundle builds. |

## Before the first upload

1. **App ID.** `com.vadimkqa.strengthtrainer` is permanent after the first upload. To change it, edit `capacitor.config.ts`, the Xcode project, `android/app/build.gradle` and the Java package folder together.
2. **Images.** Confirm that you may use the pictures in `public/photos/` and `public/streak-achievements/` in a paid app.
3. **Private files.** This repository is public. Remove personal plans from `tests/fixtures/` or make the repository private if you do not want them seen. GitHub Pages from a private repository needs a paid GitHub plan, and the privacy page must stay online.
4. **Text.** Read `store/listing.md` and `public/privacy.html`. You are responsible for what they promise.

## App Store

1. Join the [Apple Developer Program](https://developer.apple.com/programs/) (yearly fee).
2. In [App Store Connect](https://appstoreconnect.apple.com), create an app with bundle ID `com.vadimkqa.strengthtrainer`. Register the ID first under **Certificates, Identifiers & Profiles** if it is not listed.
3. Under **Users and Access → Integrations → App Store Connect API**, create a team key with the **Admin** role, which lets GitHub create the signing certificate. Download the `.p8` file; Apple offers it once.
4. In GitHub, open **Settings → Environments**, create `app-store`, allow only the `main` branch, and add these secrets. Never put them in a file, chat or issue.

   | Secret | Value |
   | --- | --- |
   | `APPLE_TEAM_ID` | Your 10-character team ID |
   | `APP_STORE_CONNECT_KEY_ID` | The key's ID |
   | `APP_STORE_CONNECT_ISSUER_ID` | The issuer ID above the key list |
   | `APP_STORE_CONNECT_KEY_P8` | The full text of the `.p8` file |

5. Run **Actions → iOS and Android apps** on `main` with **Sign the iPhone app** ticked. The build appears in App Store Connect under **TestFlight**.
6. Install it with TestFlight on your iPhone and train with it before you submit it.
7. Add the texts from `store/listing.md` and the pictures from `store/screenshots/ios/`, answer the age rating and App Privacy questions, then submit for review.

From April 2027 Apple requires the iOS 27 SDK. Update `runs-on` in the workflow to an image with Xcode 27 before then.

## Google Play

1. Open a [Play Console](https://play.google.com/console) account (one-time fee).
2. Create an upload key on your computer and keep the file and passwords safe:

   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```

3. In GitHub, create the environment `google-play`, allow only `main`, and add `ANDROID_KEYSTORE_BASE64` (the output of `base64 -i upload.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`) and `ANDROID_KEY_PASSWORD`.
4. Run the workflow on `main` with **Sign the Android bundle** ticked and download `android-play-bundle`.
5. Create the app in Play Console, keep **Play App Signing** on, and upload the `.aab` file to a closed test.
6. Fill in **App content**: privacy policy, data safety, ads, content rating, target audience and the health apps declaration. The answers are in `store/listing.md`.
7. Personal accounts created after 13 November 2023 need [at least 12 testers opted in for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465) before they can apply for production. Plan for this first.

## Charging money

Nothing is charged today. Both stores require their own payment system for digital subscriptions sold in the app, so that needs products in both consoles, a purchase plugin, a restore button and terms of use. Add it after the free version has passed review.

## Local commands

Node 24 is required.

```bash
npm run build:native
```

This builds the web part and copies it into both projects. Then `npx cap open ios` (Mac with Xcode 26 or newer) or `npx cap open android` (Android Studio). `scripts/generate-store-icons.py` recreates the icons and `scripts/store-screenshots.cjs` the store pictures.
