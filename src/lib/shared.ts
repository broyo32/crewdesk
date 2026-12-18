// Reading and changing children/pets shared between CrewDesks (see sharing.ts).
import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { useLive } from './hooks';
import { computeAccess, DETAIL_FIELDS, pointerId, type Part, type ProfileKind, type Shares } from './sharing';
import type { Group, InGroup } from './types';

interface Pointer {
  id: string;
  kind: ProfileKind;
  homeGid: string;
  profileId: string;
  homeLabel?: string;
}

/** Own profiles of a CrewDesk plus those shared with it, live. */
export function useProfiles<T>(group: Group | undefined, kind: ProfileKind, enabled = true): { data: InGroup<T>[]; loading: boolean } {
  const gid = enabled ? group?.id : undefined;
  const ownQ = useMemo(() => (gid ? collection(db, 'groups', gid, kind) : null), [gid, kind]);
  const { data: own, loading } = useLive<T & { id: string }>(ownQ, [ownQ]);
  const ptrQ = useMemo(() => (gid ? query(collection(db, 'groups', gid, 'shared'), where('kind', '==', kind)) : null), [gid, kind]);
  const { data: ptrs } = useLive<Pointer>(ptrQ, [ptrQ]);
  const key = ptrs.map((p) => p.id).sort().join(',');
  const [shared, setShared] = useState<Record<string, InGroup<T>>>({});
  useEffect(() => {
    setShared({});
    const unsubs = ptrs.map((p) =>
      onSnapshot(
        doc(db, 'groups', p.homeGid, kind, p.profileId),
        (snap) => setShared((all) => {
          const next = { ...all };
          if (snap.exists()) next[p.id] = { ...(snap.data() as T), id: snap.id, home: p.homeGid, homeLabel: p.homeLabel };
          else delete next[p.id];
          return next;
        }),
        () => setShared((all) => {
          const next = { ...all };
          delete next[p.id];
          return next;
        }),
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, kind]);
  const data = useMemo(() => {
    const mine = own.map((o) => ({ ...o, home: gid! }) as InGroup<T>);
    const ids = new Set(mine.map((m) => m.id));
    const others = Object.values(shared).filter((s) => !ids.has(s.id));
    return [...mine, ...others].sort((a, b) => String((a as { name?: string }).name ?? '').localeCompare(String((b as { name?: string }).name ?? ''), 'es'));
  }, [own, shared, gid]);
  return { data, loading };
}

/** Ficha details (allergies, vet…): in details/info, or still on the profile for old ones. */
export function useDetails<T extends object>(base: string | null, profile: T, kind: ProfileKind): { data: Record<string, string>; loading: boolean } {
  const [state, setState] = useState<{ data: Record<string, string> | null; loading: boolean }>({ data: null, loading: !!base });
  useEffect(() => {
    if (!base) return;
    return onSnapshot(doc(db, base, 'details', 'info'), (s) => setState({ data: s.exists() ? (s.data() as Record<string, string>) : null, loading: false }), () => setState({ data: null, loading: false }));
  }, [base]);
  if (!base) return { data: {}, loading: false };
  const legacy: Record<string, string> = {};
  for (const f of DETAIL_FIELDS[kind]) {
    const v = (profile as Record<string, unknown>)[f];
    if (typeof v === 'string') legacy[f] = v;
  }
  return { data: { ...legacy, ...(state.data ?? {}) }, loading: state.loading };
}

/** Moves Ficha details off the profile into details/info, so sharing can hide them. */
export async function moveDetails(base: string, kind: ProfileKind): Promise<void> {
  const snap = await getDoc(doc(db, base));
  const data = snap.data() ?? {};
  const fields = DETAIL_FIELDS[kind].filter((f) => f in data);
  if (!fields.length) return;
  const details = Object.fromEntries(fields.map((f) => [f, data[f] ?? '']));
  await setDoc(doc(db, base, 'details', 'info'), details, { merge: true });
  await updateDoc(doc(db, base), Object.fromEntries(fields.map((f) => [f, deleteField()])));
}

/** Saves Ficha details in details/info. */
export async function saveDetails(base: string, kind: ProfileKind, values: Record<string, string>): Promise<void> {
  const details = Object.fromEntries(DETAIL_FIELDS[kind].map((f) => [f, values[f] ?? '']));
  await setDoc(doc(db, base, 'details', 'info'), details, { merge: true });
  await moveDetails(base, kind);
}

/**
 * Shares a profile with another CrewDesk (or changes how), or stops sharing
 * when `share` is null. Run by a member of the home CrewDesk who is also a
 * member of the target one.
 */
export async function setShare(kind: ProfileKind, home: Group, id: string, current: Shares | undefined, target: Pick<Group, 'id' | 'memberIds'>, share: { parts: Part[]; edit: boolean } | null): Promise<void> {
  const homeGid = home.id;
  const base = `groups/${homeGid}/${kind}/${id}`;
  await moveDetails(base, kind);
  const shares: Shares = { ...(current ?? {}) };
  if (share) shares[target.id] = { ...share, uids: [...target.memberIds] };
  else delete shares[target.id];
  const { access, viewerIds } = computeAccess(kind, shares);
  await updateDoc(doc(db, base), { shares, access, viewerIds, homeLabel: `${home.emoji} ${home.name}` });
  const ptr = doc(db, 'groups', target.id, 'shared', pointerId(kind, homeGid, id));
  if (share) await setDoc(ptr, { kind, homeGid, profileId: id, homeLabel: `${home.emoji} ${home.name}` });
  // If I'm not in that CrewDesk I can't remove its pointer; it's harmless (the
  // profile no longer lets them in) and the server tidies it up later.
  else await deleteDoc(ptr).catch(() => {});
  if (kind === 'pets') await syncPetCares(homeGid, id, access.cares?.read ?? [], access.cares?.write ?? []);
}

/** Copies a pet's "cares" lists onto each of its care tasks. */
export async function syncPetCares(homeGid: string, petId: string, viewers: string[], editors: string[]): Promise<void> {
  const cares = await getDocs(query(collection(db, 'groups', homeGid, 'cares'), where('petId', '==', petId)));
  if (cares.empty) return;
  const batch = writeBatch(db);
  cares.docs.forEach((c) => batch.update(c.ref, { viewerIds: viewers, editorIds: editors }));
  await batch.commit();
}
