import { useMemo } from 'react';
import { collection, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { useLive } from './hooks';
import { diffDays, today } from './time';
import type { BabyLog, Child, LogType, Medication, Tracked } from './types';

export function useChildren(gid: string | undefined) {
  const q = useMemo(() => (gid ? query(collection(db, 'groups', gid, 'children'), orderBy('name')) : null), [gid]);
  return useLive<Child>(q, [q]);
}

export function useLastLog(gid: string, cid: string, type: LogType) {
  const q = useMemo(
    () => query(collection(db, 'groups', gid, 'children', cid, 'logs'), where('type', '==', type), orderBy('start', 'desc'), limit(1)),
    [gid, cid, type],
  );
  const { data } = useLive<BabyLog>(q, [q]);
  return data[0] ?? null;
}

/** Active medication of a child or pet, given its Firestore path. */
export function useMedsAt(base: string) {
  const q = useMemo(() => query(collection(db, base, 'meds'), where('active', '==', true)), [base]);
  return useLive<Medication>(q, [q]);
}

export const useMeds = (gid: string, cid: string) => useMedsAt(`groups/${gid}/children/${cid}`);

/** Pregnancy week from the due date (40 weeks): { week, day, daysLeft }. */
export function pregnancyWeek(dueDate: string, now = new Date()): { week: number; day: number; daysLeft: number } {
  const daysLeft = diffDays(dueDate, today(now));
  const gestDays = 280 - daysLeft;
  return { week: Math.max(0, Math.floor(gestDays / 7)), day: Math.max(0, gestDays % 7), daysLeft };
}

/** "4 meses", "2 años y 3 meses", "12 días". */
export function age(birthDate: string, now = new Date()): string {
  const t = today(now);
  const days = diffDays(t, birthDate);
  if (days < 0) return 'aún no ha nacido';
  if (days < 31) return days === 1 ? '1 día' : `${days} días`;
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = t.split('-').map(Number);
  let months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0);
  if (months < 24) return months === 1 ? '1 mes' : `${months} meses`;
  const years = Math.floor(months / 12);
  months %= 12;
  return months ? `${years} años y ${months} ${months === 1 ? 'mes' : 'meses'}` : `${years} años`;
}

export const DEFAULT_CHECKLIST = [
  'Cuna o minicuna',
  'Silla de coche (grupo 0+)',
  'Carrito',
  'Bañera y termómetro de baño',
  'Bodies y pijamas (talla 0-3 m)',
  'Pañales y toallitas',
  'Bolsa para el hospital',
  'Cambiador',
  'Biberones y esterilizador',
  'Vigilabebés',
];

export const TRACK_ALL: Tracked = { feed: true, diaper: true, sleep: true };
export const TRACK_NONE: Tracked = { feed: false, diaper: false, sleep: false };

export const stageOf = (c: Child): 'baby' | 'kid' => c.stage ?? 'baby';

/** Which daily trackers are on for this child. */
export function trackedOf(c: Child): Tracked {
  return c.track ?? (stageOf(c) === 'kid' ? TRACK_NONE : TRACK_ALL);
}
