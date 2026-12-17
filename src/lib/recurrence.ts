// Recurring events. Shared by the web app and the Cloud Functions, so it must
// stay free of browser or Firebase imports.
import { addDays, addMonths, parseDay, weekday, wallToDate, timeOf, diffDays } from './time';

export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Recurrence {
  freq: Freq;
  /** Every N days/weeks/months/years. */
  interval: number;
  /** Weekly only: 0 = Monday … 6 = Sunday. Empty means the start's weekday. */
  byWeekday?: number[];
  /** Last day (inclusive), "YYYY-MM-DD". */
  until?: string | null;
  /** Total number of occurrences, the first one included. */
  count?: number | null;
}

const MAX_STEPS = 20000;

/** Yields every occurrence start ("YYYY-MM-DDTHH:mm"), in order, skipping exceptions. */
export function* occurrences(start: string, rec: Recurrence | null | undefined, exdates: string[] = []): Generator<string> {
  const time = timeOf(start);
  const startDay = start.slice(0, 10);
  const skip = new Set(exdates);
  const at = (day: string) => `${day}T${time}`;

  if (!rec) {
    if (!skip.has(startDay)) yield at(startDay);
    return;
  }

  const interval = Math.max(1, Math.floor(rec.interval || 1));
  let produced = 0;
  const done = (day: string) => (rec.until && day > rec.until) || (rec.count && produced >= rec.count);

  const emit = function* (day: string) {
    produced++;
    if (!skip.has(day)) yield at(day);
  };

  if (rec.freq === 'weekly') {
    const days = [...new Set(rec.byWeekday?.length ? rec.byWeekday : [weekday(startDay)])].sort((a, b) => a - b);
    const monday = addDays(startDay, -weekday(startDay));
    for (let w = 0; w < MAX_STEPS; w += interval) {
      const weekStart = addDays(monday, w * 7);
      for (const wd of days) {
        const day = addDays(weekStart, wd);
        if (day < startDay) continue;
        if (done(day)) return;
        yield* emit(day);
      }
    }
    return;
  }

  const anchor = parseDay(startDay).d;
  for (let i = 0; i < MAX_STEPS; i++) {
    const n = i * interval;
    const day =
      rec.freq === 'daily' ? addDays(startDay, n)
      : rec.freq === 'monthly' ? addMonths(startDay, n, anchor)
      : addMonths(startDay, n * 12, anchor);
    if (done(day)) return;
    yield* emit(day);
  }
}

/** Occurrences whose day falls within [fromDay, toDay] (inclusive). */
export function occurrencesBetween(start: string, rec: Recurrence | null | undefined, exdates: string[], fromDay: string, toDay: string): string[] {
  const out: string[] = [];
  for (const occ of occurrences(start, rec, exdates)) {
    const day = occ.slice(0, 10);
    if (day > toDay) break;
    if (day >= fromDay) out.push(occ);
  }
  return out;
}

/** All-day events remind relative to 09:00 of their day. */
export function reminderTime(occurrence: string, allDay: boolean, remindMinutes: number): Date {
  const base = allDay ? `${occurrence.slice(0, 10)}T09:00` : occurrence;
  return new Date(wallToDate(base).getTime() - remindMinutes * 60000);
}

/** The first occurrence whose reminder is strictly after `after`, or null. */
export function nextReminder(
  start: string,
  rec: Recurrence | null | undefined,
  exdates: string[],
  allDay: boolean,
  remindMinutes: number,
  after: Date,
): { occurrence: string; at: Date } | null {
  for (const occ of occurrences(start, rec, exdates)) {
    const at = reminderTime(occ, allDay, remindMinutes);
    if (at.getTime() > after.getTime()) return { occurrence: occ, at };
  }
  return null;
}

/** Ends a series the day before `day` (for "this and following"). Returns null when nothing is left. */
export function truncateBefore(start: string, rec: Recurrence, day: string): Recurrence | null {
  const until = addDays(day, -1);
  if (until < start.slice(0, 10)) return null;
  return { ...rec, until: rec.until && rec.until < until ? rec.until : until, count: null };
}

const WD = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];
const UNIT: Record<Freq, [string, string]> = {
  daily: ['día', 'días'],
  weekly: ['semana', 'semanas'],
  monthly: ['mes', 'meses'],
  yearly: ['año', 'años'],
};

/** Human summary in Spanish: "Cada 3 días", "Cada semana: lunes y jueves". */
export function describe(rec: Recurrence | null | undefined, start?: string): string {
  if (!rec) return 'No se repite';
  const n = Math.max(1, rec.interval || 1);
  let text = n === 1 ? `Cada ${UNIT[rec.freq][0]}` : `Cada ${n} ${UNIT[rec.freq][1]}`;
  if (rec.freq === 'weekly') {
    const days = rec.byWeekday?.length ? [...rec.byWeekday].sort() : start ? [weekday(start.slice(0, 10))] : [];
    if (days.length) {
      const names = days.map((d) => WD[d]);
      text += `: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0]}`;
    }
  }
  if (rec.count) text += `, ${rec.count} veces`;
  else if (rec.until) text += `, hasta el ${parseDay(rec.until).d}/${parseDay(rec.until).m}/${parseDay(rec.until).y}`;
  return text;
}

export { diffDays };
