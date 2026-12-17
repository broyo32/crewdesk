import type { Timestamp } from 'firebase/firestore';
import type { Recurrence } from './recurrence';

export type GroupType = 'pareja' | 'pareja_casa' | 'piso' | 'arriesgo' | 'familia';
export type ModuleId = 'calendar' | 'shopping' | 'kids';

export interface Group {
  id: string;
  name: string;
  emoji: string;
  description?: string;
  type: GroupType;
  modules: ModuleId[];
  memberIds: string[];
  adminIds: string[];
  memberNames: Record<string, string>;
  inviteCode: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface CalEvent {
  id: string;
  groupId: string;
  title: string;
  emoji: string;
  allDay: boolean;
  /** Wall time in Spain, "YYYY-MM-DDTHH:mm". */
  start: string;
  /** Optional end time "HH:mm" on the same day. */
  endTime?: string | null;
  location?: string;
  note?: string;
  recurrence: Recurrence | null;
  /** Days ("YYYY-MM-DD") removed from the series. */
  exdates: string[];
  /** Minutes before; null = no reminder. */
  remindMinutes: number | null;
  /** Who it's for; empty = everyone in the group. */
  forUids: string[];
  childId?: string | null;
  createdBy: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  emoji: string;
  order: number;
}

export interface ShoppingItem {
  id: string;
  listId: string;
  name: string;
  qty?: string;
  note?: string;
  section: string;
  addedBy: string;
  done: boolean;
  doneAt?: Timestamp | null;
  createdAt?: Timestamp;
}

export interface Child {
  id: string;
  name: string;
  status: 'pregnancy' | 'born';
  dueDate?: string | null;
  birthDate?: string | null;
  allergies?: string;
  bloodType?: string;
  pediatrician?: string;
  school?: string;
  clothesSize?: string;
  shoeSize?: string;
  /** Baby or older kid. Missing = baby. */
  stage?: 'baby' | 'kid';
  /** What the "Día a día" tab tracks. Missing = everything for a baby, nothing for a kid. */
  track?: Tracked;
}

export interface Tracked {
  feed: boolean;
  diaper: boolean;
  sleep: boolean;
}

export type LogType = 'feed' | 'diaper' | 'sleep';

export interface BabyLog {
  id: string;
  type: LogType;
  side?: 'L' | 'R' | null;
  ml?: number | null;
  diaper?: 'wet' | 'dirty' | 'both' | null;
  start: Timestamp;
  end?: Timestamp | null;
  by: string;
}

export interface Growth {
  id: string;
  date: string;
  weightKg?: number | null;
  heightCm?: number | null;
}

export interface Medication {
  id: string;
  name: string;
  dose?: string;
  everyHours: number;
  startAt: Timestamp;
  until?: string | null;
  active: boolean;
  lastGivenAt?: Timestamp | null;
  lastGivenBy?: string | null;
  nextDoseAt?: Timestamp | null;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  order: number;
}

export const TYPE_LABEL: Record<GroupType, string> = {
  pareja: 'Pareja',
  pareja_casa: 'Pareja y casa',
  piso: 'Piso compartido',
  arriesgo: 'Pareja y piso',
  familia: 'Familia',
};

export const MAX_MEMBERS: Partial<Record<GroupType, number>> = { pareja: 2, pareja_casa: 2 };

export function modulesFor(type: GroupType): ModuleId[] {
  return type === 'piso' || type === 'arriesgo' ? ['calendar', 'shopping'] : ['calendar', 'shopping', 'kids'];
}

export const MODULE_LABEL: Record<ModuleId, string> = {
  calendar: 'Calendario',
  shopping: 'Lista de la compra',
  kids: 'Hijos y embarazo',
};
