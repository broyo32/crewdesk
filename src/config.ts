// Firebase web config for the crewdesk-e374b project. These values are not
// secret: every Firebase web app ships them to the browser. Access is guarded
// by the security rules in firestore.rules.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? 'PENDING',
  authDomain: 'crewdesk-e374b.firebaseapp.com',
  projectId: 'crewdesk-e374b',
  storageBucket: 'crewdesk-e374b.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID ?? 'PENDING',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? 'PENDING',
};

/** Public VAPID key from Firebase console → Cloud Messaging → Web Push certificates. */
export const vapidKey: string = import.meta.env.VITE_FIREBASE_VAPID_KEY ?? 'PENDING';

export const useEmulators = import.meta.env.VITE_EMULATORS === '1';
