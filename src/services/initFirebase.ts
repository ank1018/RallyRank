/**
 * Ensures a Firebase app exists. Call once before using auth() or firestore().
 * If native config (google-services.json / GoogleService-Info.plist) is present,
 * the app is created by the native SDK. Otherwise we initialize from firebase.config.
 */
import { getApps, initializeApp } from '@react-native-firebase/app';
import { firebaseConfig } from '../config/firebase.config';

let initPromise: Promise<void> | null = null;

export function ensureFirebaseApp(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const apps = getApps();
    if (apps.length > 0) return;
    const hasPlaceholders =
      firebaseConfig.apiKey.startsWith('YOUR_') ||
      firebaseConfig.appId.startsWith('YOUR_') ||
      firebaseConfig.projectId.startsWith('YOUR_');
    if (hasPlaceholders) {
      console.warn(
        '[RallyRank] Firebase config has placeholders. Add google-services.json (Android) and GoogleService-Info.plist (iOS), or set real values in src/config/firebase.config.ts'
      );
    }
    await initializeApp(firebaseConfig);
  })();
  return initPromise;
}
