// Bottom bar of a CrewDesk: up to 4 sections in the bar; with more, the
// person picks which 4 stay and the rest go under "Más" (with Ajustes).
import type { Group, ModuleId } from './types';

export interface Section {
  key: ModuleId;
  to: string;
  label: string;
  icon: string;
}

/** Sections in the bar besides Ajustes / Más. */
export const NAV_SLOTS = 4;

/** Active sections of a group, in their default order. */
export function sectionsOf(group: Group): Section[] {
  const base = `/g/${group.id}`;
  const all: Section[] = [
    { key: 'calendar', to: `${base}/calendario`, label: 'Calendario', icon: 'calendar' },
    { key: 'shopping', to: `${base}/compra`, label: 'Compra', icon: 'cart' },
    { key: 'kids', to: `${base}/hijos`, label: 'Hijos', icon: 'baby' },
    { key: 'pets', to: `${base}/mascotas`, label: 'Mascotas', icon: 'paw' },
    { key: 'plans', to: `${base}/planes`, label: 'Planes', icon: 'heart' },
  ];
  // The calendar is always there; the rest only when switched on.
  return all.filter((s) => s.key === 'calendar' || group.modules.includes(s.key));
}

/**
 * Splits sections into the bar and "Más". If they all fit, there is no "Más".
 * Until the person chooses, the first ones (in default order) fill the bar;
 * once they have chosen, the bar holds exactly their choice.
 */
export function navLayout<T extends { key: string }>(sections: T[], pins: string[] | undefined, slots = NAV_SLOTS): { bar: T[]; more: T[] } {
  if (sections.length <= slots) return { bar: sections, more: [] };
  const bar = pins ? sections.filter((s) => pins.includes(s.key)).slice(0, slots) : sections.slice(0, slots);
  const inBar = new Set(bar);
  return { bar: sections.filter((s) => inBar.has(s)), more: sections.filter((s) => !inBar.has(s)) };
}
