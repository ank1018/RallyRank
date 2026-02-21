/**
 * Firebase config for JS initialization.
 * Use this when you don't have google-services.json (Android) / GoogleService-Info.plist (iOS) in place.
 *
 * Get these from Firebase Console → Project settings → Your apps → Add app (Web) or existing web app config.
 * Replace the placeholders below with your project's values.
 */
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  appId: 'YOUR_APP_ID',
  projectId: 'YOUR_PROJECT_ID',
  databaseURL: 'https://YOUR_PROJECT_ID.firebaseio.com',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
};

/** Web client ID for Google Sign-In (client_type 3 in google-services.json oauth_client). From Firebase Console → Authentication → Sign-in method → Google → Web SDK configuration. */
export const googleWebClientId =
  '225688373780-rvgdiqrr3pm711m0m9savm7ujo4pep87.apps.googleusercontent.com';
