import type { Timestamp } from 'firebase/firestore';
import type { Recurrence } from './recurrence';
import type { CareSchedule } from './cares';
import type { Access, Shares } from './sharing';

export type GroupType = 'pareja' | 'pareja_casa' | 'piso' | 'arriesgo' | 'familia';
export type ModuleId = 'calendar' | 'shopping' | 'kids' | 'pets' | 'plans';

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
  /** Members' birthdays, "MM-DD" (no year), from their profile. */
  memberBirthdays?: Record<string, string>;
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
  petId?: string | null;
  createdBy: string;
  /** Not stored: a birthday worked out from a child's or pet's birth date. */
  virtual?: { kind: 'children' | 'pets' | 'members'; home: string; uid?: string } | null;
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
  /** Chosen emoji and colour (see kidLook.ts); missing = automatic. */
  emoji?: string;
  color?: string;
  /** Baby or older kid. Missing = baby. */
  stage?: 'baby' | 'kid';
  /** What the "Día a día" tab tracks. Missing = everything for a baby, nothing for a kid. */
  track?: Tracked;
  shares?: Shares;
  access?: Access;
  viewerIds?: string[];
  /** Name of its home CrewDesk, for people who aren't in it. */
  homeLabel?: string;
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
  byName?: string;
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
  lastGivenByName?: string | null;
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

/** Modules switched on when a CrewDesk of this type is created. */
export function modulesFor(type: GroupType): ModuleId[] {
  if (type === 'piso') return ['calendar', 'shopping'];
  if (type === 'arriesgo') return ['calendar', 'shopping', 'plans'];
  if (type === 'familia') return ['calendar', 'shopping', 'kids'];
  return ['calendar', 'shopping', 'kids', 'plans'];
}

/** Modules that can be switched on for this type (pets are off by default everywhere). */
export function availableModules(type: GroupType): ModuleId[] {
  // Plans are a couple module that a shared flat can also switch on.
  const extra: ModuleId[] = type === 'piso' ? ['plans', 'pets'] : ['pets'];
  return [...modulesFor(type), ...extra];
}

export const MODULE_LABEL: Record<ModuleId, string> = {
  calendar: 'Calendario',
  shopping: 'Lista de la compra',
  kids: 'Hijos y embarazo',
  pets: 'Mascotas',
  plans: 'Planes y pendientes',
};

/** A pet, or a group of animals with one profile (aquarium fish, turtles, ant farm). */
export interface Pet {
  id: string;
  name: string;
  emoji: string;
  kind: 'animal' | 'group';
  species?: string;
  breed?: string;
  birthDate?: string | null;
  chip?: string;
  allergies?: string;
  vet?: string;
  shares?: Shares;
  access?: Access;
  viewerIds?: string[];
  /** Name of its home CrewDesk, for people who aren't in it. */
  homeLabel?: string;
}

/** A recurring care task: for one pet, or for the whole house when petId is null. */
export interface Care {
  id: string;
  title: string;
  emoji: string;
  petId: string | null;
  schedule: CareSchedule;
  /** Day it was created: first due day. */
  startDay: string;
  lastDoneDay?: string | null;
  lastDoneAt?: Timestamp | null;
  lastDoneBy?: string | null;
  /** Due day whose "late" notification was already sent. */
  lateNotifiedFor?: string | null;
  lastDoneByName?: string | null;
  /** For a shared pet: who outside the CrewDesk may see / mark this care. */
  viewerIds?: string[];
  editorIds?: string[];
  createdBy: string;
}

/** A one-off reminder. Personal (users/{uid}/reminders) or shared with a group (groups/{gid}/reminders). */
export interface Reminder {
  id: string;
  text: string;
  /** Optional wall time "YYYY-MM-DDTHH:mm". */
  at?: string | null;
  /** When to send the push; cleared once sent. */
  pushAt?: Timestamp | null;
  done: boolean;
  doneBy?: string | null;
  doneAt?: Timestamp | null;
  /** 'high' = Importante; missing = normal. */
  priority?: 'high' | null;
  /** Manual position within its priority level (lower first); missing = by date. */
  order?: number | null;
  createdBy: string;
  createdAt?: Timestamp;
}

/** A child or pet as seen from a CrewDesk: its own, or shared from another one (`home`). */
export type InGroup<T> = T & { id: string; home: string; homeLabel?: string };
