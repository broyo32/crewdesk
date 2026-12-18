// In-memory stand-in for firebase/auth (demo mode only).
/* eslint-disable @typescript-eslint/no-explicit-any */
let current: any = null;
const subs = new Set<(u: any) => void>();
const users = new Map<string, any>();
const emit = () => subs.forEach((s) => s(current));

export const getAuth = () => ({ languageCode: 'es' });
export const connectAuthEmulator = () => {};
export function onAuthStateChanged(_a: any, cb: (u: any) => void) {
  subs.add(cb);
  setTimeout(() => cb(current), 0);
  return () => subs.delete(cb);
}
export async function createUserWithEmailAndPassword(_a: any, email: string, password: string) {
  if (users.has(email)) throw Object.assign(new Error('exists'), { code: 'auth/email-already-in-use' });
  if (password.length < 6) throw Object.assign(new Error('weak'), { code: 'auth/weak-password' });
  const user = { uid: `u${users.size + 1}`, email, displayName: '', password, providerData: [{ providerId: 'password' }] };
  users.set(email, user);
  current = user;
  emit();
  return { user };
}
export async function signInWithEmailAndPassword(_a: any, email: string, password: string) {
  const u = users.get(email);
  if (!u || u.password !== password) throw Object.assign(new Error('bad'), { code: 'auth/invalid-credential' });
  current = u;
  emit();
  return { user: u };
}
export class GoogleAuthProvider { setCustomParameters() {} }
export async function signInWithRedirect() {
  const email = 'demo@gmail.com';
  const u = users.get(email) ?? { uid: `u${users.size + 1}`, email, displayName: 'Demo Google', providerData: [{ providerId: 'google.com' }] };
  users.set(email, u);
  current = u;
  emit();
}
export async function getRedirectResult() { return null; }
export async function updateProfile(user: any, p: any) { Object.assign(user, p); }
export async function signOut() { current = null; emit(); }
export async function sendPasswordResetEmail() {}
export type User = any;
