import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
  type Query,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type { Group } from './types';

// ---------- Auth ----------

interface Profile {
  name: string;
  color: string;
  /** Per CrewDesk: sections chosen for the bottom bar. */
  navPins?: Record<string, string[]>;
  /** "YYYY-MM-DD"; only the day and month are shared with the CrewDesks. */
  birthday?: string | null;
}

interface AuthState {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
}

const AuthCtx = createContext<AuthState>({ user: null, profile: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    if (!u) {
      setProfile(null);
      setLoading(false);
    }
  }), []);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        const data = snap.data();
        // First Google sign-in: there is no signup form, so create the profile
        // from the Google account name. Only on a server answer, never from the
        // offline cache, so an existing profile is never overwritten.
        if (!snap.exists() && !snap.metadata.fromCache && user.providerData.some((p) => p.providerId === 'google.com')) {
          void setDoc(doc(db, 'users', user.uid), { name: user.displayName ?? '', color: '#D95A3C', createdAt: serverTimestamp() });
        }
        setProfile({ name: data?.name ?? user.displayName ?? '', color: data?.color ?? '#E2674A', navPins: data?.navPins ?? {}, birthday: data?.birthday ?? null });
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [user]);

  return <AuthCtx.Provider value={{ user, profile, loading }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export function useUid(): string {
  const { user } = useAuth();
  if (!user) throw new Error('Not signed in');
  return user.uid;
}

// ---------- Firestore ----------

/** Live list from a query, with ids. Pass null to skip. */
export function useLive<T>(q: Query<DocumentData> | null, deps: unknown[]): { data: T[]; loading: boolean } {
  const [state, setState] = useState<{ data: T[]; loading: boolean }>({ data: [], loading: !!q });
  useEffect(() => {
    if (!q) {
      setState({ data: [], loading: false });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      q,
      (snap) => setState({ data: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T), loading: false }),
      (err) => {
        console.error(err);
        setState({ data: [], loading: false });
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function useLiveDoc<T>(path: string | null): { data: (T & { id: string }) | null; loading: boolean } {
  const [state, setState] = useState<{ data: (T & { id: string }) | null; loading: boolean }>({ data: null, loading: !!path });
  useEffect(() => {
    if (!path) return;
    return onSnapshot(
      doc(db, path),
      (snap) => setState({ data: snap.exists() ? ({ id: snap.id, ...snap.data() } as T & { id: string }) : null, loading: false }),
      () => setState({ data: null, loading: false }),
    );
  }, [path]);
  return state;
}

// ---------- Groups (shared app-wide) ----------

const GroupsCtx = createContext<{ groups: Group[]; loading: boolean }>({ groups: [], loading: true });

export function GroupsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const q = useMemo(() => (user ? query(collection(db, 'groups'), where('memberIds', 'array-contains', user.uid)) : null), [user]);
  const { data, loading } = useLive<Group>(q, [q]);
  const groups = useMemo(() => [...data].sort((a, b) => a.name.localeCompare(b.name, 'es')), [data]);
  return <GroupsCtx.Provider value={{ groups, loading }}>{children}</GroupsCtx.Provider>;
}

export const useGroups = () => useContext(GroupsCtx);

export function useGroup(groupId: string | undefined): Group | undefined {
  const { groups } = useGroups();
  return groups.find((g) => g.id === groupId);
}

/** Ticks every `ms` so "hace 2 h" texts stay fresh. */
export function useNow(ms = 30000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export const GROUP_COLORS = ['#3F7FD9', '#E2674A', '#4E9A6B', '#9A62C9', '#D99A2B', '#2BA3A3'];

export function groupColor(groups: Group[], id: string): string {
  const i = groups.findIndex((g) => g.id === id);
  return GROUP_COLORS[(i < 0 ? 0 : i) % GROUP_COLORS.length];
}
