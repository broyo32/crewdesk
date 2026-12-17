// Web push through Firebase Cloud Messaging. On iPhone it only works once the
// app has been added to the Home Screen (iOS 16.4+) and the user taps a button.
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { app, db } from './firebase';
import { vapidKey } from '../config';

export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export type PushState = 'unsupported' | 'needs-install' | 'default' | 'granted' | 'denied';

export async function pushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return 'needs-install';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported().catch(() => false))) return 'unsupported';
  return Notification.permission as PushState;
}

async function tokenId(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Asks for permission (must run from a tap) and stores this device's token. */
export async function enablePush(uid: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission as PushState;
  await saveToken(uid);
  return 'granted';
}

/** Refreshes the token silently when permission was already given. */
export async function saveToken(uid: string): Promise<void> {
  if (vapidKey === 'PENDING') return;
  const registration = await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
  if (!token) return;
  await setDoc(doc(db, 'users', uid, 'tokens', await tokenId(token)), {
    token,
    ua: navigator.userAgent.slice(0, 200),
    updatedAt: serverTimestamp(),
  });
}
