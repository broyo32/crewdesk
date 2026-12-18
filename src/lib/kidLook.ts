// Colour and emoji of each child, so several kids' activities can be told apart
// on the calendar, the home screen and the Hijos list.
import type { Child } from './types';

export const KID_COLORS = ['#E2674A', '#3F7FD9', '#4E9A6B', '#9A62C9', '#D99A2B', '#2BA3A3', '#D9548A'];
export const KID_EMOJIS = ['🧒', '👧', '👦', '👶', '🧸', '🐣', '🐥', '🦁', '🐻', '🦊', '🐼', '🐸', '🦄', '⚽', '🌟'];

export interface KidLook {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

type KidLike = Pick<Child, 'name' | 'status' | 'stage' | 'emoji' | 'color'> & { id: string };

export function defaultEmoji(k: Pick<Child, 'status' | 'stage'>): string {
  if (k.status === 'pregnancy') return '🤰';
  return k.stage === 'kid' ? '🧒' : '👶';
}

/**
 * Looks of the kids of one CrewDesk. Kids without a chosen colour get the
 * first palette colours not taken by the others, in a stable order (by id).
 */
export function looksOf(kids: KidLike[]): KidLook[] {
  const taken = new Set(kids.map((k) => k.color).filter(Boolean));
  const free = KID_COLORS.filter((c) => !taken.has(c));
  let i = 0;
  let j = 0;
  // Kids and babies without a chosen emoji take turns, so twins don't look alike.
  const kidEmojis = ['🧒', '👧', '👦'];
  const babyEmojis = ['👶', '🧸', '🐣', '🐥'];
  let n = 0;
  return [...kids]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((k) => ({
      id: k.id,
      name: k.name,
      emoji: k.emoji || (k.status === 'pregnancy' ? defaultEmoji(k) : k.stage === 'kid' ? kidEmojis[j++ % kidEmojis.length] : babyEmojis[n++ % babyEmojis.length]),
      color: k.color || free[i++ % Math.max(free.length, 1)] || KID_COLORS[0],
    }));
}

/** First palette colour not used by these kids, for a new one. */
export function nextColor(kids: KidLike[]): string {
  const used = new Set(looksOf(kids).map((l) => l.color));
  return KID_COLORS.find((c) => !used.has(c)) ?? KID_COLORS[kids.length % KID_COLORS.length];
}

/** "#RRGGBB" → soft background with the given alpha. */
export function soft(hex: string, alpha = 0.16): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
