import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { occurrencesBetween } from './recurrence';
import type { CalEvent } from './types';
import { useBirthdays } from './birthdayEvents';

export interface Occurrence {
  event: CalEvent;
  start: string;
  day: string;
}

/** Live events of several groups at once (the unified calendar). */
export function useEventsOf(groupIds: string[]): { events: CalEvent[]; loading: boolean } {
  const key = groupIds.join(',');
  const [byGroup, setByGroup] = useState<Record<string, CalEvent[]>>({});
  const [loaded, setLoaded] = useState<Set<string>>(new Set());

  useEffect(() => {
    setByGroup({});
    setLoaded(new Set());
    const unsubs = groupIds.map((gid) =>
      onSnapshot(
        collection(db, 'groups', gid, 'events'),
        (snap) => {
          setByGroup((prev) => ({ ...prev, [gid]: snap.docs.map((d) => ({ ...(d.data() as Omit<CalEvent, 'id' | 'groupId'>), id: d.id, groupId: gid })) }));
          setLoaded((prev) => new Set(prev).add(gid));
        },
        (err) => {
          console.error(err);
          setLoaded((prev) => new Set(prev).add(gid));
        },
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const birthdays = useBirthdays();
  const events = useMemo(() => {
    // Someone in several of these CrewDesks: their birthday shows once.
    const seen = new Set<string>();
    const bdays = birthdays.filter((b) => {
      if (!groupIds.includes(b.groupId)) return false;
      if (b.virtual?.kind !== 'members') return true;
      const k = `${b.virtual.uid}-${b.start}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
    return [...Object.values(byGroup).flat(), ...bdays];
  }, [byGroup, birthdays, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { events, loading: loaded.size < groupIds.length };
}

export function expand(events: CalEvent[], fromDay: string, toDay: string, forUid?: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const ev of events) {
    if (forUid && ev.forUids?.length && !ev.forUids.includes(forUid)) continue;
    for (const start of occurrencesBetween(ev.start, ev.recurrence, ev.exdates ?? [], fromDay, toDay)) {
      out.push({ event: ev, start, day: start.slice(0, 10) });
    }
  }
  return out.sort((a, b) => {
    if (a.day !== b.day) return a.day < b.day ? -1 : 1;
    if (a.event.allDay !== b.event.allDay) return a.event.allDay ? -1 : 1;
    return a.start < b.start ? -1 : a.start > b.start ? 1 : a.event.title.localeCompare(b.event.title);
  });
}

export const REMIND_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Sin aviso' },
  { value: 0, label: 'A la hora' },
  { value: 10, label: '10 min antes' },
  { value: 30, label: '30 min antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '1 día antes' },
  { value: 2880, label: '2 días antes' },
];
