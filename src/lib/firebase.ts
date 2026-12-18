import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { firebaseConfig, useEmulators } from '../config';

// Google sign-in goes through /__/auth/* on our own domain (vercel.json proxies
// it to Firebase). Same-site sign-in is what makes it work in Safari and in the
// iPhone home-screen app, which block the cross-site storage the default
// firebaseapp.com flow needs.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
export const app = initializeApp({
  ...firebaseConfig,
  authDomain: isLocal || useEmulators ? firebaseConfig.authDomain : location.host,
});
export const auth = getAuth(app);
auth.languageCode = 'es';

// Local cache: the app keeps working without signal (the shopping list in the
// supermarket) and syncs when the connection is back.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
