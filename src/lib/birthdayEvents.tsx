// Birthdays of children and pets shown as (read-only) calendar events.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { doc, deleteField, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useAuth, useGroups } from './hooks';
import { useProfiles } from './shared';
import { birthdaysBetween, birthdayTitle, monthDayIn } from './birthdays';
import { today } from './time';
import type { CalEvent, Child, Group, Pet } from './types';

const Ctx = createContext<CalEvent[]>([]);

export function BirthdaysProvider({ children }: { children: ReactNode }) {
  const { groups } = useGroups();
  const [found, setFound] = useState<Record<string, CalEvent[]>>({});
  const report = useCallback((key: string, evs: CalEvent[]) => {
    setFound((all) => (JSON.stringify(all[key]) === JSON.stringify(evs) ? all : { ...all, [key]: evs }));
  }, []);
  const events = useMemo(() => {
    // A shared profile is seen from several CrewDesks: keep one birthday each.
    const seen = new Set<string>();
    return Object.values(found).flat().filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  }, [found]);
  const mine = groups.map((g) => g.id);
  const { user, profile } = useAuth();
  const uid = user?.uid;
  // Keep my birthday ("MM-DD") on every CrewDesk I'm in, also ones I join later.
  const md = profile ? (profile.birthday ? profile.birthday.slice(5, 10) : null) : undefined;
  // Runs when the list of CrewDesks or my birthday changes, not on every group
  // update, so it never races with the save in Perfil.
  const groupKey = groups.map((g) => g.id).join(',');
  useEffect(() => {
    if (uid && md) syncBirthday(groups, uid, `2000-${md}`);
  }, [groupKey, uid, md]); // eslint-disable-line react-hooks/exhaustive-deps
  const year = Number(today().slice(0, 4));
  const members = useMemo(() => groups.flatMap((g) => Object.entries(g.memberBirthdays ?? {})
    .filter(([u]) => g.memberIds.includes(u))
    .flatMap(([u, mmdd]) => {
      const name = u === uid ? 'Tu cumpleaños' : `Cumpleaños de ${g.memberNames?.[u] ?? 'alguien'}`;
      return [year - 1, year, year + 1, year + 2].map((y): CalEvent => {
        const day = monthDayIn(mmdd, y);
        return { ...base, id: `bday-members-${u}-${y}-${g.id}`, groupId: g.id, title: name, start: `${day}T00:00`, virtual: { kind: 'members', home: g.id, uid: u } };
      });
    })), [groups, uid, year]);
  return (
    <Ctx.Provider value={[...events, ...members]}>
      {groups.filter((g) => g.modules.includes('kids')).map((g) => <Probe key={`c${g.id}`} group={g} kind="children" mine={mine} report={report} />)}
      {groups.filter((g) => g.modules.includes('pets')).map((g) => <Probe key={`p${g.id}`} group={g} kind="pets" mine={mine} report={report} />)}
      {children}
    </Ctx.Provider>
  );
}

function Probe({ group, kind, mine, report }: { group: Group; kind: 'children' | 'pets'; mine: string[]; report: (key: string, evs: CalEvent[]) => void }) {
  const { data } = useProfiles<Child & Pet>(group, kind);
  const year = Number(today().slice(0, 4));
  const evs = useMemo(() => data.flatMap((p) => {
    if (!p.birthDate || (kind === 'children' && p.status === 'pregnancy')) return [];
    // Shown in its home CrewDesk; in this one only if I'm not in its home.
    if (p.home !== group.id && mine.includes(p.home)) return [];
    return birthdaysBetween(p.birthDate, year - 2, year + 5).map(({ day, age }): CalEvent => ({
      id: `bday-${kind}-${p.id}-${day.slice(0, 4)}`,
      groupId: group.id,
      title: birthdayTitle(p.name, age),
      emoji: '🎂',
      allDay: true,
      start: `${day}T00:00`,
      endTime: null,
      location: '',
      note: '',
      recurrence: null,
      exdates: [],
      remindMinutes: null,
      forUids: [],
      childId: kind === 'children' ? p.id : null,
      petId: kind === 'pets' ? p.id : null,
      createdBy: '',
      virtual: { kind, home: p.home },
    }));
  }), [data, kind, group.id, mine, year]);
  useEffect(() => report(`${kind}:${group.id}`, evs), [kind, group.id, evs, report]);
  return null;
}

export const useBirthdays = () => useContext(Ctx);

const base: Omit<CalEvent, 'id' | 'groupId' | 'title' | 'start'> = {
  emoji: '🎂', allDay: true, endTime: null, location: '', note: '', recurrence: null, exdates: [], remindMinutes: null, forUids: [], childId: null, petId: null, createdBy: '',
};

/** Writes my birthday ("MM-DD", or removes it) on each CrewDesk where it differs. */
export async function syncBirthday(groups: Group[], uid: string, birthday: string | null) {
  const md = birthday ? birthday.slice(5, 10) : null;
  await Promise.all(groups.filter((g) => (g.memberBirthdays?.[uid] ?? null) !== md).map((g) =>
    updateDoc(doc(db, 'groups', g.id), { [`memberBirthdays.${uid}`]: md ?? deleteField() }).catch(() => {})));
}
