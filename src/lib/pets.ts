import { useMemo } from 'react';
import { collection, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';
import { useLive } from './hooks';
import type { Care, Pet } from './types';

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
