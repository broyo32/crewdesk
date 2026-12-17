import { diffDays, today, shortDay, dateToWall, timeOf } from '../../src/lib/time';

export { dateToWall, timeOf };

/** "Hoy", "Mañana", "el vie 19 dic". */
export function relativeDayText(day: string, now = new Date()): string {
  const diff = diffDays(day, today(now));
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  return `El ${shortDay(day)}`;
}
