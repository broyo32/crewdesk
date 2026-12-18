// Plans and to-do lists (couple module): lists of trips, films and series and
// day plans, with hearts, a roulette and proposals that become calendar events.
import { addDays, weekday } from './time';

export type PlanKind = 'trips' | 'media' | 'day' | 'custom';
export type PlanWhere = 'casa' | 'fuera';
export type PlanLength = 'rato' | 'medio' | 'dia';
/** 0 = free, 1 = €, 2 = €€, 3 = €€€. */
export type PlanBudget = 0 | 1 | 2 | 3;

export interface PlanList {
  id: string;
  name: string;
  emoji: string;
  kind: PlanKind;
  order: number;
}

export interface PlanItem {
  id: string;
  listId: string;
  title: string;
  emoji?: string;
  note?: string;
  link?: string;
  /** Who suggested it. */
  by: string;
  /** Who gave it a heart. */
  likes: string[];
  done: boolean;
  doneAt?: { toMillis(): number } | null;
  createdAt?: { toMillis(): number } | null;
  where?: PlanWhere | null;
  length?: PlanLength | null;
  budget?: PlanBudget | null;
  location?: string;
  platform?: string;
  mediaType?: 'peli' | 'serie' | null;
  difficulty?: 'facil' | 'media' | 'dificil' | null;
  season?: string;
}

export interface Proposal {
  id: string;
  itemId: string;
  title: string;
  emoji: string;
  /** "YYYY-MM-DD" */
  day: string;
  /** "HH:mm", or null for all day. */
  time: string | null;
  location?: string;
  by: string;
  status: 'pending' | 'accepted' | 'declined';
  answeredBy?: string | null;
  eventId?: string | null;
}

export const DEFAULT_LISTS: Omit<PlanList, 'id'>[] = [
  { name: 'Excursiones', emoji: '🥾', kind: 'trips', order: 0 },
  { name: 'Películas y series', emoji: '🎬', kind: 'media', order: 1 },
  { name: 'Planes de día', emoji: '☀️', kind: 'day', order: 2 },
];

export const KIND_EMOJI: Record<PlanKind, string> = { trips: '🥾', media: '🎬', day: '☀️', custom: '✨' };

export const WHERE_LABEL: Record<PlanWhere, string> = { casa: '🏠 En casa', fuera: '🌳 Fuera' };
export const LENGTH_LABEL: Record<PlanLength, string> = { rato: 'Un rato', medio: 'Medio día', dia: 'Día entero' };
export const BUDGET_LABEL: Record<PlanBudget, string> = { 0: 'Gratis', 1: '€', 2: '€€', 3: '€€€' };
export const DIFFICULTY_LABEL = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' } as const;

/** Where a plan happens: its own field, or what its list implies (films at home, trips outside). */
export function whereOf(item: PlanItem, kind: PlanKind): PlanWhere | null {
  if (item.where) return item.where;
  if (kind === 'media') return 'casa';
  if (kind === 'trips') return 'fuera';
  return null;
}

/** Everyone in the CrewDesk gave it a heart (with at least two people). */
export function likedByAll(item: PlanItem, memberIds: string[]): boolean {
  return memberIds.length > 1 && memberIds.every((u) => item.likes.includes(u));
}

/**
 * Order of a list: pending first, those with everyone's heart on top, then by
 * number of hearts, then newest. Done ones go last, most recently done first.
 */
export function sortPlans(items: PlanItem[], memberIds: string[]): PlanItem[] {
  const ms = (t?: { toMillis(): number } | null) => t?.toMillis() ?? Number.MAX_SAFE_INTEGER;
  return [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done) return ms(b.doneAt) - ms(a.doneAt);
    const all = Number(likedByAll(b, memberIds)) - Number(likedByAll(a, memberIds));
    if (all) return all;
    if (b.likes.length !== a.likes.length) return b.likes.length - a.likes.length;
    return ms(b.createdAt) - ms(a.createdAt);
  });
}

export interface RouletteFilter {
  listId: string | null;
  where: PlanWhere | null;
  length: PlanLength | null;
  /** Highest budget accepted. */
  maxBudget: PlanBudget | null;
}

/**
 * Plans the roulette may pick: not done and matching the filters. A plan
 * without the field a filter asks about still counts, so half-filled plans
 * aren't left out.
 */
export function rouletteCandidates(items: PlanItem[], lists: PlanList[], f: RouletteFilter): PlanItem[] {
  const kindOf = (id: string) => lists.find((l) => l.id === id)?.kind ?? 'custom';
  return items.filter((i) => {
    if (i.done) return false;
    if (f.listId && i.listId !== f.listId) return false;
    const w = whereOf(i, kindOf(i.listId));
    if (f.where && w && w !== f.where) return false;
    if (f.length && i.length && i.length !== f.length) return false;
    if (f.maxBudget != null && i.budget != null && i.budget > f.maxBudget) return false;
    return true;
  });
}

/** A plan with no hearts counts 1; each heart adds 2. */
export const weightOf = (i: PlanItem) => 1 + 2 * i.likes.length;

/** Picks a plan, favourites weighted. `rand` in [0, 1). */
export function spin(candidates: PlanItem[], rand: number = Math.random()): PlanItem | null {
  if (!candidates.length) return null;
  const total = candidates.reduce((s, i) => s + weightOf(i), 0);
  let r = rand * total;
  for (const i of candidates) {
    r -= weightOf(i);
    if (r < 0) return i;
  }
  return candidates[candidates.length - 1];
}

/** Next Saturday from `day` ("YYYY-MM-DD"); today if it is Saturday. */
export function nextSaturday(day: string): string {
  const wd = weekday(day); // 0 = Monday … 6 = Sunday
  return addDays(day, (5 - wd + 7) % 7);
}

/** Generic ideas offered by the app, by type of list. */
export const IDEAS: Record<PlanKind, { title: string; emoji: string; extra?: Partial<PlanItem> }[]> = {
  trips: [
    { title: 'Ruta por la montaña más cercana', emoji: '⛰️', extra: { length: 'dia', budget: 0 } },
    { title: 'Visitar un pueblo con encanto', emoji: '🏘️', extra: { length: 'dia', budget: 1 } },
    { title: 'Día de playa o de río', emoji: '🏖️', extra: { length: 'dia', budget: 0 } },
    { title: 'Ruta en bici', emoji: '🚲', extra: { length: 'medio', budget: 0 } },
    { title: 'Ver el amanecer desde un mirador', emoji: '🌅', extra: { length: 'rato', budget: 0 } },
    { title: 'Escapada de fin de semana', emoji: '🧳', extra: { length: 'dia', budget: 3 } },
    { title: 'Visitar una bodega', emoji: '🍷', extra: { length: 'medio', budget: 2 } },
    { title: 'Buscar una cascada', emoji: '💧', extra: { length: 'dia', budget: 0 } },
  ],
  media: [
    { title: 'Maratón de una saga', emoji: '🍿', extra: { mediaType: 'peli' } },
    { title: 'Un clásico que nunca hayáis visto', emoji: '🎞️', extra: { mediaType: 'peli' } },
    { title: 'Un documental', emoji: '🌍', extra: { mediaType: 'peli' } },
    { title: 'Una serie corta para un fin de semana', emoji: '📺', extra: { mediaType: 'serie' } },
    { title: 'Una peli de miedo con la luz apagada', emoji: '👻', extra: { mediaType: 'peli' } },
    { title: 'La peli favorita del otro', emoji: '💝', extra: { mediaType: 'peli' } },
  ],
  day: [
    { title: 'Cena en un restaurante nuevo', emoji: '🍽️', extra: { where: 'fuera', length: 'rato', budget: 2 } },
    { title: 'Cocinar algo nuevo juntos', emoji: '👩‍🍳', extra: { where: 'casa', length: 'rato', budget: 1 } },
    { title: 'Noche de juegos de mesa', emoji: '🎲', extra: { where: 'casa', length: 'rato', budget: 0 } },
    { title: 'Picnic en el parque', emoji: '🧺', extra: { where: 'fuera', length: 'medio', budget: 1 } },
    { title: 'Ir a un concierto', emoji: '🎶', extra: { where: 'fuera', length: 'rato', budget: 2 } },
    { title: 'Museo o exposición', emoji: '🖼️', extra: { where: 'fuera', length: 'medio', budget: 1 } },
    { title: 'Spa o masajes', emoji: '💆', extra: { where: 'fuera', length: 'medio', budget: 3 } },
    { title: 'Desayuno largo sin prisas', emoji: '🥐', extra: { where: 'casa', length: 'rato', budget: 0 } },
    { title: 'Mercadillo o rastro', emoji: '🛍️', extra: { where: 'fuera', length: 'medio', budget: 1 } },
    { title: 'Ver las estrellas', emoji: '✨', extra: { where: 'fuera', length: 'rato', budget: 0 } },
  ],
  custom: [],
};
