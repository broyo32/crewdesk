// Order of reminders: two priority levels, and within each one the manual
// order people set (those never moved go after, by date).

export interface ReminderSortable {
  at?: string | null;
  createdAt?: { toMillis(): number } | null;
  priority?: 'high' | null;
  order?: number | null;
  done: boolean;
}

/** Dated ones first (soonest first), then undated by creation. */
export function byDate(a: ReminderSortable, b: ReminderSortable): number {
  if (!!a.at !== !!b.at) return a.at ? -1 : 1;
  if (a.at && b.at && a.at !== b.at) return a.at.localeCompare(b.at);
  return (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0);
}

/** Within one level: manually placed ones by their order, then the rest by date. */
export function sortLevel<T extends ReminderSortable>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ao = a.order ?? null;
    const bo = b.order ?? null;
    if (ao !== null && bo !== null && ao !== bo) return ao - bo;
    if ((ao === null) !== (bo === null)) return ao === null ? 1 : -1;
    return byDate(a, b);
  });
}

/** Pending split by level (Importante first); done ones last, most recent first. */
export function arrange<T extends ReminderSortable & { doneAt?: { toMillis(): number } | null }>(list: T[]): { high: T[]; normal: T[]; done: T[] } {
  const pending = list.filter((r) => !r.done);
  return {
    high: sortLevel(pending.filter((r) => r.priority === 'high')),
    normal: sortLevel(pending.filter((r) => r.priority !== 'high')),
    done: list.filter((r) => r.done).sort((a, b) => (b.doneAt?.toMillis() ?? 0) - (a.doneAt?.toMillis() ?? 0)),
  };
}

/** New order of a level after moving item `from` to position `to`. */
export function move<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  if (to < 0 || to >= out.length || from === to) return out;
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}
