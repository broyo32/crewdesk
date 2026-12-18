// App-wide lookup childId → colour/emoji/name, from every CrewDesk with Hijos
// (own children and those shared with it).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useGroups } from './hooks';
import { useProfiles } from './shared';
import { looksOf, soft, type KidLook } from './kidLook';
import type { Child, Group } from './types';

const Ctx = createContext<Record<string, KidLook>>({});

export function KidLooksProvider({ children }: { children: ReactNode }) {
  const { groups } = useGroups();
  const [byGroup, setByGroup] = useState<Record<string, KidLook[]>>({});
  const report = useCallback((gid: string, looks: KidLook[]) => {
    setByGroup((all) => (JSON.stringify(all[gid]) === JSON.stringify(looks) ? all : { ...all, [gid]: looks }));
  }, []);
  const map = useMemo(() => {
    const m: Record<string, KidLook> = {};
    Object.values(byGroup).flat().forEach((l) => { m[l.id] = l; });
    return m;
  }, [byGroup]);
  return (
    <Ctx.Provider value={map}>
      {groups.filter((g) => g.modules.includes('kids')).map((g) => <Probe key={g.id} group={g} report={report} />)}
      {children}
    </Ctx.Provider>
  );
}

function Probe({ group, report }: { group: Group; report: (gid: string, looks: KidLook[]) => void }) {
  const { data } = useProfiles<Child>(group, 'children');
  // Colours are worked out among the kids of the same home CrewDesk, so a
  // shared child looks the same everywhere.
  const looks = useMemo(() => {
    const homes = [...new Set(data.map((k) => k.home))];
    return homes.flatMap((h) => looksOf(data.filter((k) => k.home === h)));
  }, [data]);
  useEffect(() => report(group.id, looks), [group.id, looks, report]);
  return null;
}

/** Look of every child I can see, by id. */
export const useKidLooks = () => useContext(Ctx);

/** Look of one child, if the event is linked to one. */
export function useKidLook(childId: string | null | undefined): KidLook | undefined {
  const all = useKidLooks();
  return childId ? all[childId] : undefined;
}

/** Small coloured tag with the child's emoji and name. */
export function KidTag({ look }: { look: KidLook }) {
  return (
    <span className="kid-tag" style={{ background: soft(look.color), color: look.color }}>
      {look.emoji} {look.name}
    </span>
  );
}
