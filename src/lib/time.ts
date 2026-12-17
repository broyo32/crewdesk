// Wall-clock helpers. Every date the user types is a "wall" string in Spain
// time ("YYYY-MM-DD" or "YYYY-MM-DDTHH:mm"), converted to an absolute instant
// only when needed. Pure date maths uses UTC so the device's zone never leaks in.
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

export const TZ = 'Europe/Madrid';

const pad = (n: number) => String(n).padStart(2, '0');

export function parseDay(day: string): { y: number; m: number; d: number } {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return { y, m, d };
}

export function dayFromUTC(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function utcOf(day: string): Date {
  const { y, m, d } = parseDay(day);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(day: string, n: number): string {
  const t = utcOf(day);
  t.setUTCDate(t.getUTCDate() + n);
  return dayFromUTC(t);
}

/** Adds months keeping the day of month, clamped to the month's last day (31 Jan + 1 → 28/29 Feb). */
export function addMonths(day: string, n: number, anchorDay?: number): string {
  const { y, m, d } = parseDay(day);
  const want = anchorDay ?? d;
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${pad(nm + 1)}-${pad(Math.min(want, last))}`;
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(day: string): number {
  return (utcOf(day).getUTCDay() + 6) % 7;
}

export function diffDays(a: string, b: string): number {
  return Math.round((utcOf(a).getTime() - utcOf(b).getTime()) / 86400000);
}

export function wallToDate(wall: string): Date {
  const full = wall.length === 10 ? `${wall}T00:00` : wall;
  return fromZonedTime(`${full}:00`, TZ);
}

export function dateToWall(date: Date): string {
  return formatInTimeZone(date, TZ, "yyyy-MM-dd'T'HH:mm");
}

export function today(now: Date = new Date()): string {
  return formatInTimeZone(now, TZ, 'yyyy-MM-dd');
}

export function timeOf(wall: string): string {
  return wall.length > 10 ? wall.slice(11, 16) : '00:00';
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function monthName(m: number): string {
  return MONTHS[m - 1];
}

export function longDay(day: string): string {
  const { m, d } = parseDay(day);
  return `${WEEKDAYS[weekday(day)]}, ${d} de ${MONTHS[m - 1]}`;
}

export function shortDay(day: string): string {
  const { m, d } = parseDay(day);
  return `${WEEKDAYS[weekday(day)].slice(0, 3)} ${d} ${MONTHS_SHORT[m - 1]}`;
}

export function relativeDay(day: string, now: Date = new Date()): string {
  const diff = diffDays(day, today(now));
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  if (diff === -1) return 'Ayer';
  return shortDay(day);
}

/** "hace 2 h 40 min" style elapsed time. */
export function elapsed(from: Date, now: Date = new Date()): string {
  const mins = Math.max(0, Math.round((now.getTime() - from.getTime()) / 60000));
  if (mins < 1) return 'ahora mismo';
  if (mins < 60) return `hace ${mins} min`;
  const h = Math.floor(mins / 60);
  const rest = mins % 60;
  if (h < 24) return rest ? `hace ${h} h ${rest} min` : `hace ${h} h`;
  const days = Math.floor(h / 24);
  return days === 1 ? 'hace 1 día' : `hace ${days} días`;
}

/** Compact elapsed time for big numbers: "ahora", "25 min", "2 h 40", "3 d". */
export function elapsedShort(from: Date, now: Date = new Date()): string {
  const mins = Math.max(0, Math.round((now.getTime() - from.getTime()) / 60000));
  if (mins < 1) return 'ahora';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ${String(mins % 60).padStart(2, '0')}`;
  return `${Math.floor(h / 24)} d`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function clock(date: Date): string {
  return formatInTimeZone(date, TZ, 'HH:mm');
}
