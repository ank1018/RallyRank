# Firebase setup for RallyRank

This guide walks you through creating a Firebase project and enabling **Email/Password** and **Phone** authentication so the app can sign in users.

---

## 1. Create or open a Firebase project

1. Go to the **Firebase Console**: [https://console.firebase.google.com/](https://console.firebase.google.com/)
2. Sign in with your Google account.
3. Click **Create a project** (or select an existing project).
4. Follow the wizard: name the project (e.g. `RallyRank`), enable/disable Google Analytics as you prefer, then create.

**Docs:** [Create a Firebase project](https://firebase.google.com/docs/projects/create-project)

---

## 2. Register your app (Android / iOS)

1. In the project overview, click the **Android** or **iOS** icon to add an app.
2. **Android:** Enter your package name (e.g. `com.rallyrank` — must match `applicationId` in `android/app/build.gradle`).  
   **iOS:** Enter your bundle ID (e.g. `org.rallyrank` — must match the one in Xcode).
3. (Optional) Add App nickname and Debug signing SHA-1 for Android.
4. Click **Register app**.
5. **Download config files:**
   - **Android:** Download `google-services.json` and place it in `android/app/`.
   - **iOS:** Download `GoogleService-Info.plist` and add it to the app in Xcode (e.g. under the app target).
6. Complete the remaining steps (add Firebase SDK, etc.). The React Native Firebase docs cover this.

**Firebase:**  
- [Add Android app](https://firebase.google.com/docs/android/setup#register-app)  
- [Add iOS app](https://firebase.google.com/docs/ios/setup#register-app)

### After registering your Android app (e.g. RallyRankAndroid)

1. **Package name:** The Android package name you entered in Firebase must match this project’s `applicationId`. In this repo it is `com.rallyrank` (see `android/app/build.gradle`). If you used a different package in Firebase, either re-add the app with `com.rallyrank`, or change `applicationId` and `namespace` in `android/app/build.gradle` to match and update `android/app/src/main/...` package folders if needed.

2. **Download `google-services.json`:** In Firebase Console → Project settings → Your apps → select your Android app (e.g. RallyRankAndroid) → Download `google-services.json`. Place it in **`android/app/google-services.json`** (replace the existing file if you have one).

3. **Add SHA-1 for Phone Auth (required for sign-in with phone number):**  
   From the project root run:
   ```bash
   npm run firebase:android-sha1
   ```
   (Or: `cd android && ./gradlew signingReport --no-daemon`.)  
   In the output, find the **SHA-1** (and optionally SHA-256) under the **debug** variant. In Firebase Console → Project settings → Your apps → RallyRankAndroid → **Add fingerprint**, paste the SHA-1 and save. Add the SHA-256 as well if you want. For release builds you’ll add your release keystore’s SHA-1 later.

4. **Continue with step 3 below** to add the Firebase SDK and Gradle plugin if you haven’t already, then build and run:
   ```bash
   npx react-native run-android
   ```

---

## 3. Add Firebase SDK to your app

Install the React Native Firebase packages and wire up the native projects. RallyRank uses **App** (core), **Auth**, and **Firestore**.

### 3.1 Install npm packages

From the project root:

```bash
# npm
npm install @react-native-firebase/app @react-native-firebase/auth @react-native-firebase/firestore

# or Yarn
yarn add @react-native-firebase/app @react-native-firebase/auth @react-native-firebase/firestore
```

The `@react-native-firebase/app` module must be installed before Auth or Firestore. No manual `initializeApp()` is needed when using native config files—the SDK uses them automatically.

**Docs:** [React Native Firebase – Install (NPM)](https://rnfirebase.io/#1-install-via-npm)

### 3.2 Android: Gradle and config file

The Google services Gradle plugin makes `google-services.json` available to the Firebase SDKs. Use either the **plugins** syntax (recommended) or the **buildscript** syntax.

**Config file:** ensure `google-services.json` (from step 2) is at `android/app/google-services.json`.

#### Option A – Plugins block (recommended)

**Project-level** (`android/build.gradle` or `android/build.gradle.kts`):

- **Groovy** (`build.gradle`): in `buildscript` add the classpath, or at the top level add:
  ```groovy
  plugins {
    id("com.google.gms.google-services") version "4.4.4" apply false
  }
  ```
  (If your root file has no `plugins` block yet, add one; if it already uses `buildscript` for other deps, use Option B instead.)

- **Kotlin DSL** (`build.gradle.kts`):
  ```kotlin
  plugins {
    // ...
    id("com.google.gms.google-services") version "4.4.4" apply false
  }
  ```

**App-level** (`android/app/build.gradle` or `android/app/build.gradle.kts`):

- **Groovy:** after `apply plugin: 'com.android.application'` add:
  ```groovy
  apply plugin: 'com.google.gms.google-services'
  ```
  Or inside a `plugins { }` block:
  ```groovy
  plugins {
    id("com.android.application")
    id("com.google.gms.google-services")
    // ...
  }
  ```

- **Kotlin DSL:**
  ```kotlin
  plugins {
    id("com.android.application")
    id("com.google.gms.google-services")
    // ...
  }
  ```

- **Firebase BoM (optional for React Native Firebase):** If you add native Firebase dependencies yourself, use the BoM so versions stay compatible. In the app-level `dependencies { }` block:
  ```groovy
  implementation(platform("com.google.firebase:firebase-bom:34.9.0"))
  // implementation("com.google.firebase:firebase-analytics")  // etc.
  ```
  With React Native Firebase, the native SDKs are usually brought in by the library; you only need the plugin and `google-services.json`.

#### Option B – Buildscript (legacy)

If your project still uses `buildscript` to manage plugins:

**Project-level** (`android/build.gradle`), inside `buildscript { dependencies { ... } }`:
```groovy
classpath 'com.google.gms:google-services:4.4.4'
```

**App-level** (`android/app/build.gradle`), at the top after `apply plugin: 'com.android.application'`:
```groovy
apply plugin: 'com.google.gms.google-services'
```

After adding the plugin, sync the project with Gradle (e.g. “Sync Now” in Android Studio or `npx react-native run-android`).

**Docs:** [React Native Firebase – Android setup](https://rnfirebase.io/#2-android-setup) · [Add Firebase to your Android project](https://firebase.google.com/docs/android/setup#add-sdk)

### 3.3 iOS: Podfile and config file

1. **Podfile** (`ios/Podfile`): inside your target, add **before** the `use_react_native` (or similar) line:

   ```ruby
   use_frameworks! :linkage => :static
   $RNFirebaseAsStaticFramework = true
   ```

2. **Config file:** add `GoogleService-Info.plist` (from step 2) to the Xcode project (e.g. drag into the app target and check “Copy items if needed”).

3. **AppDelegate:** so Firebase is configured at launch, add:
   - **Swift** (`ios/YourApp/AppDelegate.swift`): `import Firebase` at the top, and inside `application(_:didFinishLaunchingWithOptions:)` add `FirebaseApp.configure()` at the start of the method.
   - **Objective-C** (`ios/YourApp/AppDelegate.mm`): `#import <Firebase.h>` at the top, and inside `didFinishLaunchingWithOptions` add `[FIRApp configure];` at the start.

4. **Install pods and run:**

   ```bash
   cd ios && pod install --repo-update && cd ..
   npx react-native run-ios
   ```

**Docs:** [React Native Firebase – iOS setup](https://rnfirebase.io/#3-ios-setup)

### 3.4 Rebuild the app

After changing Gradle or Podfile and adding config files:

```bash
# Android
npx react-native run-android

# iOS (if not done in 3.3)
cd ios && pod install --repo-update && cd ..
npx react-native run-ios
```

**Full guide:** [React Native Firebase – Getting started](https://rnfirebase.io/)

---

## 4. Enable Authentication sign-in methods

1. In the Firebase Console, open **Build → Authentication** (or [Authentication](https://console.firebase.google.com/project/_/authentication)).
2. If prompted, click **Get started** to enable Auth.
3. Open the **Sign-in method** tab.
4. **Email/Password:**
   - Click **Email/Password**.
   - Turn **Enable** on.
   - (Optional) Turn **Email link (passwordless sign-in)** on if you want it.
   - Click **Save**.
5. **Phone:**
   - Click **Phone**.
   - Turn **Enable** on.
   - Click **Save**.
6. **Google:**
   - Click **Google**.
   - Turn **Enable** on.
   - Set a **Project support email** (required).
   - Click **Save**. The **Web client ID** (and Web client secret) are created automatically; the app uses the Web client ID from `google-services.json` (see `src/config/firebase.config.ts` if you need to override it).

**Docs:** [Enable sign-in methods](https://firebase.google.com/docs/auth/web/start#enable-sign-in-methods) · [Google sign-in](https://firebase.google.com/docs/auth/android/google-signin)  
**Help:** [Configure sign-in methods](https://support.google.com/firebase/answer/6400716)

### 4.1 Enable billing for Phone (SMS) sign-in

Phone Authentication sends SMS messages and **requires a billing account** on your Firebase project. Without it you get errors like `BILLING_NOT_ENABLED` (status 17499) or "An internal error has occurred."

1. In Firebase Console go to **Project settings** (gear) → **Usage and billing** (or [console.firebase.google.com](https://console.firebase.google.com) → your project → ⚙️ → **Usage and billing**).
2. Click **Modify plan** or **Upgrade** and choose the **Blaze (pay as you go)** plan.
3. Link or create a **Google Cloud billing account** (add a payment method). You are only charged for usage above the free tier; Phone Auth has a [free quota](https://firebase.google.com/docs/phone-number-verification/pricing) (e.g. limited free SMS per day depending on region).
4. After billing is enabled, Phone sign-in and "Send OTP" should work.

**Links:** [Firebase pricing](https://firebase.google.com/pricing) · [Phone verification pricing](https://firebase.google.com/docs/phone-number-verification/pricing) · [Auth billing troubleshooting](https://firebase.google.com/support/troubleshooter/auth/billing)

### 4.2 "App not authorized" / Invalid app info in play_integrity_token

If you see **This app is not authorized to use Firebase Authentication** or **Invalid app info in play_integrity_token** even after adding SHA-1 and SHA-256:

1. **Confirm package name**  
   In Firebase Console → Project settings → Your apps → your Android app, the **Package name** must be exactly `com.rallyrank` (same as `applicationId` in `android/app/build.gradle`).

2. **Confirm both fingerprints**  
   For that Android app, under **SHA certificate fingerprints**, add both (from `:app:signingReport` **Variant: debug**, Store: `android/app/debug.keystore`):
   - **SHA-1:** `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
   - **SHA-256:** `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`  
   Paste with no extra spaces; use the values from your own `npm run firebase:android-sha1` if your keystore is different.

3. **Re-download `google-services.json`**  
   In the same app settings, click **Download google-services.json** and replace `android/app/google-services.json` in your project. Then do a clean build.

4. **Clean build and reinstall**  
   ```bash
   cd android && ./gradlew clean && cd ..
   npx react-native run-android
   ```  
   Uninstall the app from the device/emulator first, then run again so the new config is used.

5. **Wait for propagation**  
   After adding or changing fingerprints, wait 5–15 minutes (sometimes longer) before testing again.

6. **Resolving auth hangs (loader / timeouts)**  
   If sign-in or sign-up stays on the loader or times out (e.g. on emulator with "TLS Handshake failed"), use a **release build on a real device**:
   - Build a release APK from the project root:
     ```bash
     cd android && ./gradlew assembleRelease && cd ..
     ```
   - APK path: `android/app/build/outputs/apk/release/app-release.apk`.
   - Install on a physical device (e.g. `adb install android/app/build/outputs/apk/release/app-release.apk` or copy the file and open it).
   - Release uses the same debug keystore by default (see `android/app/build.gradle`). For production, [create and use a release keystore](https://reactnative.dev/docs/signed-apk-android) and add its SHA-1 in Firebase.
   - Email/Password and Phone auth typically work more reliably on a real device; the app uses the default Firebase flow (no forced reCAPTCHA in debug).

7. **"Unable to load profile" or DEVELOPER_ERROR**  
   If you see "Unable to load profile" on the Profile screen or logcat shows `ConnectionResult{statusCode=DEVELOPER_ERROR}` from `com.rallyrank`, the app's **SHA-1 is not registered** for the build you're using. Fix it:
   - Run `npm run firebase:android-sha1` (or `cd android && ./gradlew signingReport --no-daemon`).
   - In the report, find the **SHA-1** for the variant you're running (**debug** or **release**).
   - In Firebase Console → Project settings → Your apps → your Android app → **Add fingerprint** → paste the SHA-1 and save. Add SHA-256 if you like.
   - Wait 5–15 minutes for propagation, then use **Retry** on the Profile screen or restart the app.

---

## 5. (Optional) Use config in code instead of native files

If you are not using `google-services.json` / `GoogleService-Info.plist`, you can initialize Firebase from JavaScript:

1. In Firebase Console go to **Project settings** (gear icon) → **Your apps**.
2. If you added a **Web** app, use its config; otherwise add a **Web** app and copy the config object.
3. In the project, open `src/config/firebase.config.ts` and replace the placeholders:

```ts
export const firebaseConfig = {
  apiKey: '...',
  appId: '...',
  projectId: '...',
  databaseURL: 'https://YOUR_PROJECT_ID.firebaseio.com',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: '...',
};
```

**Docs:** [Add Firebase to your JavaScript project](https://firebase.google.com/docs/web/setup#add-sdk)

---

## 6. Firestore (for profiles and match history)

1. In the console, go to **Build → Firestore Database**.
2. Click **Create database**; choose **Start in test mode** (or production with rules you define).
3. Pick a location and enable.

**Docs:** [Create a Firestore database](https://firebase.google.com/docs/firestore/quickstart#create)

**Security (required for profile to load):** The app reads/writes `users/{userId}` and related collections. If you see **"Unable to load profile"** and logcat shows `PERMISSION_DENIED` or **"Missing or insufficient permissions"** from Firestore, you must deploy rules that allow authenticated users to read their own user document. In Firebase Console → **Firestore Database → Rules**, replace or add rules so they include:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /users/{userId}/matchHistory/{docId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /appIdIndex/{appId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null;
    }
    match /phoneIndex/{phone} {
      allow read: if request.auth != null;
      allow write: if request.auth != null;
    }
    match /emailIndex/{email} {
      allow read: if request.auth != null;
      allow write: if request.auth != null;
    }
  }
}
```

Click **Publish**. Without these rules (or with expired test-mode rules), profile fetch will fail with PERMISSION_DENIED even though the user exists in Auth.

---

## 7. Quick reference links

| What | Link |
|------|------|
| Firebase Console | [console.firebase.google.com](https://console.firebase.google.com/) |
| Auth overview | [firebase.google.com/docs/auth](https://firebase.google.com/docs/auth) |
| Email/Password (web) | [firebase.google.com/docs/auth/web/password-auth](https://firebase.google.com/docs/auth/web/password-auth) |
| Phone auth (web) | [firebase.google.com/docs/auth/web/phone-auth](https://firebase.google.com/docs/auth/web/phone-auth) |
| React Native Firebase | [rnfirebase.io](https://rnfirebase.io/) |
| React Native Firebase Auth | [rnfirebase.io/auth/usage](https://rnfirebase.io/auth/usage) |
| Firestore quickstart | [firebase.google.com/docs/firestore/quickstart](https://firebase.google.com/docs/firestore/quickstart) |
| React Native Firebase – Getting started | [rnfirebase.io](https://rnfirebase.io/) |
| React Native Firebase – Android | [rnfirebase.io/#2-android-setup](https://rnfirebase.io/#2-android-setup) |
| React Native Firebase – iOS | [rnfirebase.io/#3-ios-setup](https://rnfirebase.io/#3-ios-setup) |

---

After completing these steps, enable **Email/Password** and **Phone** in the Sign-in method tab and add your app’s config (native files or `firebase.config.ts`). Rebuild the app; it can then sign in users with email or phone.
