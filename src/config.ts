// Firebase web config for the crewdesk-e374b project. These values are not
// secret: every Firebase web app ships them to the browser. Access is guarded
// by the security rules in firestore.rules.
export const firebaseConfig = {
  apiKey: 'AIzaSyAU2YJ2hfieT7ZCjz1f-9Z7mCFv5qSUY3M',
  authDomain: 'crewdesk-e374b.firebaseapp.com',
  projectId: 'crewdesk-e374b',
  storageBucket: 'crewdesk-e374b.firebasestorage.app',
  messagingSenderId: '257585884764',
  appId: '1:257585884764:web:52dfaf851c50e2caf3c099',
};

/** Public VAPID key from Firebase console → Cloud Messaging → Web Push certificates. */
export const vapidKey =
  'BPvTH5npXzNYLVdUqZTCAqrlrBrvdnJ0Mo1Ltj7-Rfn7txpIsM2XKZd3mPqX2WN6xYK4i0m1MhsXbj6W4S0xfGo';

export const useEmulators = import.meta.env.VITE_EMULATORS === '1';
