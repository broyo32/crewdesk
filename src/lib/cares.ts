// Pet care tasks ("Limpiar areneros", "Rellenar agua de las tortugas"…).
// Pure date logic shared by the web app and the Cloud Functions.
import { addDays, diffDays, weekday } from './time';

/** Every N days, or on fixed weekdays (0 = Monday … 6 = Sunday, as in weekday()). */
export type CareSchedule = { kind: 'every'; days: number } | { kind: 'weekdays'; days: number[] };

export interface CareTiming {
  schedule: CareSchedule;
  /** Day the care was created ("YYYY-MM-DD"): first due day when never done. */
  startDay: string;
  /** Day it was last marked done, or null. */
  lastDoneDay?: string | null;
}

export type CareStatus = 'ok' | 'today' | 'late';

/** First day on or after `from` that falls on one of the weekdays. */
function nextWeekday(from: string, days: number[]): string {
  if (days.length === 0) return from;
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i);
    if (days.includes(weekday(d))) return d;
  }
  return from;
}

/**
 * The day the care is next due.
 * - Every N days: N days after it was last done (e.g. every 2, done Monday → Wednesday).
 * - Weekdays: the next chosen weekday after it was last done.
 * Never done: from the day it was created.
 */
export function dueDay(c: CareTiming): string {
  const s = c.schedule;
  if (s.kind === 'every') return c.lastDoneDay ? addDays(c.lastDoneDay, Math.max(1, s.days)) : c.startDay;
  return nextWeekday(c.lastDoneDay ? addDays(c.lastDoneDay, 1) : c.startDay, s.days);
}

/** On track before the due day, "today" on it, "late" from the next day. */
export function careStatus(c: CareTiming, day: string): CareStatus {
  const due = dueDay(c);
  return due > day ? 'ok' : due === day ? 'today' : 'late';
}

/** Days overdue (0 when not late). */
export function daysLate(c: CareTiming, day: string): number {
  return Math.max(0, diffDays(day, dueDay(c)));
}

const WEEKDAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** "Cada día", "Cada 3 días", "Lunes y jueves", "Todos los días". */
export function scheduleText(s: CareSchedule): string {
  if (s.kind === 'every') return s.days <= 1 ? 'Cada día' : `Cada ${s.days} días`;
  const days = [...s.days].sort((a, b) => a - b);
  if (days.length === 7) return 'Todos los días';
  const names = days.map((d) => WEEKDAY_NAMES[d]);
  const text = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
