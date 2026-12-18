import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { useLive } from './hooks';
import type { Care, InGroup, Pet } from './types';

export function usePets(gid: string | undefined) {
  const q = useMemo(() => (gid ? query(collection(db, 'groups', gid, 'pets'), orderBy('name')) : null), [gid]);
  return useLive<Pet>(q, [q]);
}

export function useCares(gid: string | undefined) {
  const q = useMemo(() => (gid ? query(collection(db, 'groups', gid, 'cares'), orderBy('title')) : null), [gid]);
  return useLive<Care>(q, [q]);
}

/** Emoji choices for a new pet profile. */
export const PET_EMOJIS = ['🐱', '🐶', '🐟', '🐠', '🐢', '🐜', '🐰', '🐹', '🐦', '🦎', '🐍', '🐴'];

/** Ideas shown when adding a care task. */
export const CARE_IDEAS: { title: string; emoji: string; days: number }[] = [
  { title: 'Limpiar areneros', emoji: '🧹', days: 1 },
  { title: 'Rellenar bebedero', emoji: '💧', days: 3 },
  { title: 'Dar de comer', emoji: '🍽️', days: 1 },
  { title: 'Cambiar agua', emoji: '🚰', days: 7 },
  { title: 'Limpiar acuario', emoji: '🫧', days: 14 },
  { title: 'Cepillar', emoji: '🪮', days: 7 },
];

/**
 * Care tasks of pets shared with a CrewDesk from other ones. From a home I'm a
 * member of I read them all; otherwise only those listing me (rules allow no more).
 */
export function useSharedPetCares(uid: string, shared: InGroup<Pet>[], myGroupIds: string[]): (Care & { home: string })[] {
  const homes = [...new Set(shared.map((p) => p.home))].sort();
  const key = homes.join(',') + '|' + myGroupIds.join(',');
  const [byHome, setByHome] = useState<Record<string, (Care & { home: string })[]>>({});
  useEffect(() => {
    setByHome({});
    const unsubs = homes.map((home) => {
      const col = collection(db, 'groups', home, 'cares');
      const q = myGroupIds.includes(home) ? col : query(col, where('viewerIds', 'array-contains', uid));
      return onSnapshot(
        q,
        (snap) => setByHome((all) => ({ ...all, [home]: snap.docs.map((d) => ({ ...(d.data() as Care), id: d.id, home })) })),
        () => setByHome((all) => ({ ...all, [home]: [] })),
      );
    });
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, uid]);
  const ids = new Set(shared.map((p) => `${p.home}/${p.id}`));
  return Object.values(byHome).flat().filter((c) => c.petId && ids.has(`${c.home}/${c.petId}`));
}
