import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { groupColor, useAuth, useGroups, useLive, useNow } from '../lib/hooks';
import { expand, useEventsOf, type Occurrence } from '../lib/events';
import { addDays, clock, dateToWall, elapsed, relativeDay, shortDay, timeOf, today } from '../lib/time';
import { BottomNav, Icon, Ring } from '../components/ui';
import { enablePush, isIOS, pushState, saveToken, type PushState } from '../lib/push';
import { useLastLog, useMeds, useMedsAt, pregnancyWeek, trackedOf } from '../lib/kids';
import { useCares, useSharedPetCares } from '../lib/pets';
import { useProfiles } from '../lib/shared';
import { rights, type Access, type Part, type ProfileKind } from '../lib/sharing';
import { CareAttention } from '../components/Cares';
import { RemindersSection, useReminders } from '../components/Reminders';
import { careStatus } from '../lib/cares';
import type { Proposal } from '../lib/plans';
import { KidTag, useKidLook } from '../lib/kidLooks';
import { soft } from '../lib/kidLook';
import { TYPE_LABEL, type Child, type Group, type InGroup, type Pet } from '../lib/types';

export const HOME_NAV = [
  { to: '/', label: 'Inicio', icon: 'home', end: true },
  { to: '/calendario', label: 'Calendario', icon: 'calendar' },
  { to: '/perfil', label: 'Perfil', icon: 'user' },
];

function greeting(now: Date): string {
  const h = Number(dateToWall(now).slice(11, 13));
  return h < 6 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

/** Live count of pending shopping items across groups. */
function usePending(groupIds: string[]): number {
  const key = groupIds.join(',');
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    const unsubs = groupIds.map((gid) =>
      onSnapshot(query(collection(db, 'groups', gid, 'items'), where('done', '==', false)), (s) => setCounts((c) => ({ ...c, [gid]: s.size })), () => {}),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return Object.values(counts).reduce((a, b) => a + b, 0);
}

export function Home() {
  const { user, profile } = useAuth();
  const uid = user!.uid;
  const { groups, loading } = useGroups();
  const now = useNow();
  const t = today(now);
  const ids = useMemo(() => groups.map((g) => g.id), [groups]);
  const { events } = useEventsOf(ids);
  const twoWeeks = useMemo(() => expand(events, t, addDays(t, 13), uid), [events, t, uid]);
  const todays = twoWeeks.filter((o) => o.day === t);
  const nowWall = dateToWall(now);
  const nextToday = todays.find((o) => !o.event.allDay && o.start >= nowWall) ?? null;
  const week = twoWeeks.filter((o) => o.day > t && o.day <= addDays(t, 7));
  const shopGroups = useMemo(() => groups.filter((g) => g.modules.includes('shopping')).map((g) => g.id), [groups]);
  const pending = usePending(shopGroups);
  const kidGroups = groups.filter((g) => g.modules.includes('kids'));
  const name = profile?.name || '';

  return (
    <>
      <main className="screen">
        <header className="row">
          <Link to="/perfil" className="icon-btn" aria-label="Perfil" style={{ background: 'var(--cyan-soft)', color: 'var(--cyan-text)', fontWeight: 800 }}>
            {(name || '?').slice(0, 1).toUpperCase()}
          </Link>
          <div className="grow">
            <p className="faint">{greeting(now)}</p>
            <p style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.01em' }}>{name}</p>
          </div>
          <Link to="/calendario" className="icon-btn" aria-label="Calendario"><Icon name="calendar" size={20} /></Link>
        </header>

        {!loading && groups.length === 0 ? (
          <Welcome />
        ) : (
          <>
            <Hero uid={uid} groups={groups} now={now} todays={todays} next={nextToday} later={twoWeeks.find((o) => o.day > t) ?? null} kidGroups={kidGroups} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Link to={shopGroups[0] ? `/g/${shopGroups[0]}/compra` : '/'} className="tile">
                <span className="faint">Lista de la compra</span>
                <span className="stat-num">{pending}</span>
                <span className="faint">{pending === 1 ? 'producto pendiente' : 'productos pendientes'}</span>
              </Link>
              <Link to="/calendario?vista=proximos" className="tile cyan">
                <span className="faint">Próximos 7 días</span>
                <span className="stat-num">{week.length}</span>
                <span className="faint ellipsis">{week[0] ? `siguiente: ${relativeDay(week[0].day, now).toLowerCase()}` : 'nada a la vista'}</span>
              </Link>
            </div>

            <Attention uid={uid} groups={groups} />

            <RemindersSection uid={uid} groups={groups} />

            <section className="stack">
              <div className="row between">
                <h2>Hoy</h2>
                <Link to="/calendario" className="link">Ver calendario</Link>
              </div>
              <div className="list">
                {todays.map((o) => <TodayRow key={o.event.id + o.start} occ={o} groups={groups} now={nowWall} />)}
                {kidGroups.map((g) => <KidsToday key={g.id} group={g} />)}
                {todays.length === 0 && kidGroups.length === 0 && <p className="empty">Nada en el calendario. ¡Día libre!</p>}
              </div>
            </section>

            <section className="stack">
              <h2>Tus CrewDesks</h2>
              <div className="list">
                {groups.map((g) => (
                  <Link key={g.id} to={`/g/${g.id}`} className="item">
                    <span className="icon-tile" style={{ position: 'relative' }}>
                      {g.emoji || '🏠'}
                      <span className="dot" style={{ position: 'absolute', top: -2, right: -2, width: 11, height: 11, border: '2px solid var(--tile)', background: groupColor(groups, g.id) }} />
                    </span>
                    <span className="grow">
                      <span className="item-title ellipsis">{g.name}</span>
                      <span className="faint">{TYPE_LABEL[g.type]} · {g.memberIds.length === 1 ? 'solo tú' : `${g.memberIds.length} miembros`}</span>
                    </span>
                    <Icon name="chevron" size={18} />
                  </Link>
                ))}
                <Link to="/nuevo" className="item" style={{ color: 'var(--cyan-text)' }}>
                  <span className="icon-tile cyan"><Icon name="plus" size={20} /></span>
                  <span className="item-title">Crear CrewDesk</span>
                </Link>
              </div>
            </section>
          </>
        )}
      </main>
      <BottomNav items={HOME_NAV} />
    </>
  );
}

function Welcome() {
  return (
    <div className="hero" style={{ flexDirection: 'column', gap: 14, alignItems: 'flex-start' }}>
      <span className="label">Bienvenido a CrewDesk</span>
      <span className="mid">Crea vuestro primer CrewDesk</span>
      <p style={{ color: 'var(--on-navy-2)', fontSize: 14 }}>Calendario compartido, lista de la compra y todo lo del bebé. Después invitas a tu pareja con un enlace.</p>
      <Link className="btn" to="/nuevo"><Icon name="plus" /> Crear CrewDesk</Link>
    </div>
  );
}

function Hero({ uid, groups, now, todays, next, later, kidGroups }: { uid: string; groups: Group[]; now: Date; todays: Occurrence[]; next: Occurrence | null; later: Occurrence | null; kidGroups: Group[] }) {
  const t = today(now);
  const [pregnancy, setPregnancy] = useState<{ week: number; day: number } | null>(null);
  const tasks = useTodayTasks(uid, groups, t);
  const count = todays.length;
  // What comes next: later today, else the first thing in the coming days.
  const upcoming = next ?? later;
  const upcomingLabel = !upcoming ? 'próximas 2 semanas' : next ? 'próximo evento' : `${relativeDay(upcoming.day, now).toLowerCase()}${upcoming.event.allDay ? '' : ` · ${timeOf(upcoming.start)}`}`;
  const total = tasks.pending + tasks.done;
  return (
    <Link to={`/calendario?dia=${t}`} className="hero">
      <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <span className="label">Hoy · {shortDay(t)}</span>
        <span className="big">{count === 0 ? (tasks.pending ? 'Sin eventos' : 'Día libre') : count === 1 ? '1 evento' : `${count} eventos`}</span>
        <span className="row wrap" style={{ gap: 6 }}>
          {!(count === 0 && pregnancy && tasks.pending) && <span className="pill">{next ? `Siguiente ${timeOf(next.start)}` : count ? 'Nada más hoy' : tasks.pending ? 'Tareas por hacer' : 'Sin planes'}</span>}
          {/* During a pregnancy the ring shows the weeks, so the to-dos go here. */}
          {pregnancy && tasks.pending > 0 && <span className="pill amber">{tasks.pending} por hacer</span>}
        </span>
        <span style={{ flex: 1, minHeight: 8 }} />
        <span className="ellipsis" style={{ fontWeight: 800, fontSize: 17 }}>{upcoming ? `${upcoming.event.emoji} ${upcoming.event.title}` : 'Nada a la vista'}</span>
        <span className="label" style={{ marginTop: -6 }}>{upcomingLabel}</span>
      </div>
      {kidGroups.map((g) => <PregnancyProbe key={g.id} group={g} onFound={setPregnancy} />)}
      {tasks.probes}
      {pregnancy ? (
        <Ring value={(pregnancy.week * 7 + pregnancy.day) / 280}>
          <div><b style={{ fontSize: 28, letterSpacing: '-0.03em' }}>{pregnancy.week}</b><br /><span style={{ fontSize: 11, color: 'var(--on-navy-2)', fontWeight: 600 }}>semanas</span></div>
        </Ring>
      ) : (
        <Ring value={total ? tasks.done / total : 1}>
          {tasks.pending > 0 ? (
            <div><b style={{ fontSize: 28, letterSpacing: '-0.03em' }}>{tasks.pending}</b><br /><span style={{ fontSize: 11, color: 'var(--on-navy-2)', fontWeight: 600 }}>{tasks.pending === 1 ? 'pendiente' : 'pendientes'}</span></div>
          ) : (
            <div><span style={{ fontSize: 24 }}>✓</span><br /><span style={{ fontSize: 11, color: 'var(--on-navy-2)', fontWeight: 600 }}>{total ? 'todo hecho' : 'nada hoy'}</span></div>
          )}
        </Ring>
      )}
    </Link>
  );
}

// ---------- Today's to-dos (for the ring): care tasks, reminders, medication ----------

type Tally = { pending: number; done: number };

/** Counts what is left to do today, and what was already done, across CrewDesks. */
function useTodayTasks(uid: string, groups: Group[], day: string): Tally & { probes: React.ReactNode } {
  const [tallies, setTallies] = useState<Record<string, Tally>>({});
  const report = useCallback((key: string, v: Tally) => {
    setTallies((all) => (all[key]?.pending === v.pending && all[key]?.done === v.done ? all : { ...all, [key]: v }));
  }, []);
  const reminders = useReminders(uid, groups);
  const end = `${day}T23:59`;
  const dueToday = reminders.filter((r) => r.at && r.at <= end);
  const remindTally = {
    pending: dueToday.filter((r) => !r.done).length,
    done: dueToday.filter((r) => r.done && r.doneAt && dateToWall(r.doneAt.toDate()).slice(0, 10) === day).length,
  };
  const keys = new Set(groups.flatMap((g) => [`cares:${g.id}`, `meds:${g.id}`]));
  const sum = Object.entries(tallies).filter(([k]) => keys.has(k.split('|')[0])).reduce((a, [, v]) => ({ pending: a.pending + v.pending, done: a.done + v.done }), remindTally);
  const probes = (
    <>
      {groups.filter((g) => g.modules.includes('pets')).map((g) => <CareProbe key={`c${g.id}`} group={g} day={day} report={report} />)}
      {groups.filter((g) => g.modules.includes('kids') || g.modules.includes('pets')).map((g) => <MedProbes key={`m${g.id}`} group={g} day={day} report={report} />)}
    </>
  );
  return { ...sum, probes };
}

type Report = (key: string, v: Tally) => void;

function CareProbe({ group, day, report }: { group: Group; day: string; report: Report }) {
  const gid = group.id;
  const { user } = useAuth();
  const { groups } = useGroups();
  const own = useCares(gid).data;
  const sharedPets = useHomeProfiles<Pet>(group, 'pets', true).filter((p) => p.home !== gid);
  const cares = [...own, ...useSharedPetCares(user!.uid, sharedPets, groups.map((g) => g.id))];
  const pending = cares.filter((c) => careStatus(c, day) !== 'ok').length;
  const done = cares.filter((c) => c.lastDoneDay === day).length;
  useEffect(() => report(`cares:${gid}`, { pending, done }), [gid, pending, done, report]);
  return null;
}

function MedProbes({ group, day, report }: { group: Group; day: string; report: Report }) {
  const can = useCan();
  const kids = useHomeProfiles<Child>(group, 'children', group.modules.includes('kids'));
  const pets = useHomeProfiles<Pet>(group, 'pets', group.modules.includes('pets'));
  const bases = [
    ...kids.filter((k) => k.status === 'born' && can(k, 'health').read).map((k) => `groups/${k.home}/children/${k.id}`),
    ...pets.filter((p) => can(p, 'health').read).map((p) => `groups/${p.home}/pets/${p.id}`),
  ];
  return <>{bases.map((b) => <MedProbe key={b} gid={group.id} base={b} day={day} report={report} />)}</>;
}

function MedProbe({ gid, base, day, report }: { gid: string; base: string; day: string; report: Report }) {
  const { data: meds } = useMedsAt(base);
  const end = `${day}T23:59`;
  const pending = meds.filter((m) => m.nextDoseAt && dateToWall(m.nextDoseAt.toDate()) <= end).length;
  const done = meds.filter((m) => m.lastGivenAt && dateToWall(m.lastGivenAt.toDate()).slice(0, 10) === day).length;
  useEffect(() => report(`meds:${gid}|${base}`, { pending, done }), [gid, base, pending, done, report]);
  return null;
}

function PregnancyProbe({ group, onFound }: { group: Group; onFound: (w: { week: number; day: number } | null) => void }) {
  const data = useHomeProfiles<Child>(group, 'children', true);
  const key = data.find((c) => c.status === 'pregnancy' && c.dueDate)?.dueDate ?? '';
  useEffect(() => {
    if (key) onFound(pregnancyWeek(key));
  }, [key, onFound]);
  return null;
}

function TodayRow({ occ, groups, now }: { occ: Occurrence; groups: Group[]; now: string }) {
  const e = occ.event;
  const past = !e.allDay && occ.start < now;
  const kid = useKidLook(e.childId);
  return (
    <Link to={`/g/${e.groupId}/calendario?dia=${occ.day}`} className="event-row" style={{ opacity: past ? 0.55 : 1 }}>
      <span className={`em ${kid ? 'kid' : ''}`} style={kid ? ({ '--kid': kid.color, background: soft(kid.color) } as React.CSSProperties) : undefined}>
        {e.emoji || '📌'}
        {groups.length > 1 && <span className="gdot" style={{ background: groupColor(groups, e.groupId) }} />}
      </span>
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="item-title ellipsis">{e.title}</span>
        <span className="faint ellipsis" style={{ display: 'block' }}>{kid && <KidTag look={kid} />}{e.location || groups.find((g) => g.id === e.groupId)?.name}</span>
      </span>
      <span className="right">
        <span className="time">{e.allDay ? 'Todo el día' : timeOf(occ.start)}</span>
        {past ? <span className="pill grey">Pasado</span> : e.recurrence ? <span className="pill cyan">Se repite</span> : null}
      </span>
    </Link>
  );
}

function KidsToday({ group }: { group: Group }) {
  const can = useCan();
  const kids = useHomeProfiles<Child>(group, 'children', true);
  return <>{kids.filter((k) => k.status === 'born' && trackedOf(k).feed && can(k, 'daily').read).map((k) => <BabyRow key={k.home + k.id} group={group} child={k} />)}</>;
}

function BabyRow({ group, child }: { group: Group; child: InGroup<Child> }) {
  const now = useNow();
  const feed = useLastLog(child.home, child.id, 'feed');
  const hours = feed ? (now.getTime() - feed.start.toDate().getTime()) / 3600000 : null;
  const look = useKidLook(child.id);
  return (
    <Link to={profileLink(group, 'hijos', child)} className="event-row">
      <span className={`em ${look ? 'kid' : ''}`} style={look ? ({ '--kid': look.color, background: soft(look.color) } as React.CSSProperties) : undefined}>{look?.emoji ?? '🍼'}</span>
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="item-title ellipsis">🍼 {child.name}</span>
        <span className="faint">{feed ? `Última toma ${elapsed(feed.start.toDate(), now)}` : 'Sin tomas apuntadas'}</span>
      </span>
      <span className="right">
        <span className="time">{feed ? clock(feed.start.toDate()) : '—'}</span>
        {hours !== null && <span className={`pill ${hours >= 3 ? 'amber' : 'green'}`}>{hours >= 3 ? 'Toca pronto' : 'Al día'}</span>}
      </span>
    </Link>
  );
}


// ---------- Children and pets seen from a CrewDesk (own + shared, without repeats) ----------

/** Own profiles plus shared ones whose home I'm not in (those already show under their home). */
function useHomeProfiles<T>(group: Group, kind: ProfileKind, enabled: boolean): InGroup<T>[] {
  const { groups } = useGroups();
  const { data } = useProfiles<T>(group, kind, enabled);
  const mine = new Set(groups.map((g) => g.id));
  return data.filter((p) => p.home === group.id || !mine.has(p.home));
}

function useCan() {
  const { user } = useAuth();
  const { groups } = useGroups();
  return (p: { home: string; access?: Access }, part: Part) => rights(p.access, part, user!.uid, groups.some((g) => g.id === p.home));
}

const profileLink = (group: Group, section: 'hijos' | 'mascotas', p: { id: string; home: string }) =>
  `/g/${group.id}/${section}/${p.id}${p.home !== group.id ? `?casa=${p.home}` : ''}`;

// ---------- Needs attention ----------

function Attention({ uid, groups }: { uid: string; groups: Group[] }) {
  return (
    <section className="stack attention">
      <h2>Necesita atención</h2>
      <div className="list white">
        <PushRow uid={uid} />
        {groups.filter((g) => g.adminIds.includes(uid)).map((g) => <JoinRows key={g.id} group={g} />)}
        {groups.filter((g) => g.modules.includes('kids')).map((g) => <MedRows key={g.id} group={g} />)}
        {groups.filter((g) => g.modules.includes('pets')).map((g) => <PetRows key={g.id} group={g} />)}
        {groups.filter((g) => g.modules.includes('plans') && g.memberIds.length > 1).map((g) => <PlanRows key={`p${g.id}`} group={g} uid={uid} />)}
      </div>
    </section>
  );
}

function PlanRows({ group, uid }: { group: Group; uid: string }) {
  const q = useMemo(() => query(collection(db, 'groups', group.id, 'proposals'), where('status', '==', 'pending')), [group.id]);
  const { data } = useLive<Proposal>(q, [q]);
  return (
    <>
      {data.filter((p) => p.by !== uid).map((p) => (
        <div key={p.id} className="item">
          <span className="icon-tile cyan">{p.emoji}</span>
          <span className="grow">
            <span className="item-title ellipsis">{p.title}</span>
            <span className="faint">{group.memberNames?.[p.by] ?? 'Alguien'} propone · {relativeDay(p.day)}{p.time ? ` · ${p.time}` : ''}</span>
          </span>
          <Link to={`/g/${group.id}/planes`} className="btn dark small">Responder</Link>
        </div>
      ))}
    </>
  );
}

function JoinRows({ group }: { group: Group }) {
  const { data } = useLive<{ id: string; name: string }>(collection(db, 'groups', group.id, 'joinRequests'), [group.id]);
  return (
    <>
      {data.map((r) => (
        <div key={r.id} className="item">
          <span className="icon-tile cyan"><Icon name="user" size={20} /></span>
          <span className="grow">
            <span className="item-title ellipsis">{r.name} quiere unirse</span>
            <span className="faint">a {group.emoji} {group.name}</span>
          </span>
          <Link to={`/g/${group.id}/ajustes`} className="btn dark small">Revisar</Link>
        </div>
      ))}
    </>
  );
}

function PetRows({ group }: { group: Group }) {
  const { user } = useAuth();
  const { groups } = useGroups();
  const can = useCan();
  const pets = useHomeProfiles<Pet>(group, 'pets', true);
  const own = useCares(group.id).data.map((c) => ({ ...c, home: group.id }));
  const shared = useSharedPetCares(user!.uid, pets.filter((p) => p.home !== group.id), groups.map((g) => g.id));
  return (
    <>
      <CareAttention group={group} cares={[...own, ...shared]} pets={pets} canMark={(c) => { const p = pets.find((x) => x.id === c.petId && x.home === c.home); return c.home === group.id || (p ? can(p, 'cares').write : false); }} />
      {pets.filter((p) => can(p, 'health').read).map((p) => <PetMeds key={p.home + p.id} group={group} pet={p} />)}
    </>
  );
}

function PetMeds({ group, pet }: { group: Group; pet: InGroup<Pet> }) {
  const now = useNow();
  const { data: meds } = useMedsAt(`groups/${pet.home}/pets/${pet.id}`);
  const due = meds.filter((m) => m.nextDoseAt && m.nextDoseAt.toDate().getTime() - now.getTime() < 2 * 3600000);
  return (
    <>
      {due.map((m) => {
        const late = m.nextDoseAt!.toDate().getTime() < now.getTime();
        return (
          <div key={m.id} className="item">
            <span className={`icon-tile ${late ? 'red' : 'amber'}`}>💊</span>
            <span className="grow">
              <span className="item-title ellipsis">{late ? `Toca ${m.name}` : `${m.name} a las ${clock(m.nextDoseAt!.toDate())}`}</span>
              <span className="faint">{pet.emoji} {pet.name}{m.dose ? ` · ${m.dose}` : ''}</span>
            </span>
            <Link to={profileLink(group, 'mascotas', pet)} className="btn secondary small">Ver</Link>
          </div>
        );
      })}
    </>
  );
}

function MedRows({ group }: { group: Group }) {
  const can = useCan();
  const kids = useHomeProfiles<Child>(group, 'children', true);
  return <>{kids.filter((k) => k.status === 'born' && can(k, 'health').read).map((k) => <ChildMeds key={k.home + k.id} group={group} child={k} />)}</>;
}

function ChildMeds({ group, child }: { group: Group; child: InGroup<Child> }) {
  const now = useNow();
  const { data: meds } = useMeds(child.home, child.id);
  const look = useKidLook(child.id);
  const due = meds.filter((m) => m.nextDoseAt && m.nextDoseAt.toDate().getTime() - now.getTime() < 2 * 3600000);
  return (
    <>
      {due.map((m) => {
        const late = m.nextDoseAt!.toDate().getTime() < now.getTime();
        return (
          <div key={m.id} className="item">
            <span className={`icon-tile ${late ? 'red' : 'amber'}`}>💊</span>
            <span className="grow">
              <span className="item-title ellipsis">{late ? `Toca ${m.name}` : `${m.name} a las ${clock(m.nextDoseAt!.toDate())}`}</span>
              <span className="faint">{look ? <KidTag look={look} /> : child.name}{m.dose ? `${look ? '' : ' · '}${m.dose}` : ''}</span>
            </span>
            <Link to={profileLink(group, 'hijos', child)} className="btn secondary small">Ver</Link>
          </div>
        );
      })}
    </>
  );
}

function PushRow({ uid }: { uid: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem('pushDismissed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    pushState().then((s) => {
      setState(s);
      if (s === 'granted') saveToken(uid).catch(() => {});
    });
  }, [uid]);
  if (!state || state === 'granted' || state === 'unsupported' || state === 'denied' || dismissed) return null;
  const close = () => {
    try { localStorage.setItem('pushDismissed', '1'); } catch { /* ignore */ }
    setDismissed(true);
  };
  const install = state === 'needs-install';
  return (
    <div className="item" style={{ alignItems: 'flex-start' }}>
      <span className="icon-tile cyan"><Icon name={install ? 'share' : 'bell'} size={20} /></span>
      <span className="grow">
        <span className="item-title">{install ? 'Instala CrewDesk para recibir avisos' : 'Activa los avisos'}</span>
        <span className="faint" style={{ display: 'block', marginTop: 2 }}>
          {install
            ? isIOS() ? 'En Safari: Compartir → «Añadir a pantalla de inicio», y ábrela desde ese icono.' : 'Añade esta web a la pantalla de inicio desde el menú del navegador.'
            : 'Citas, medicación y lo que añada tu pareja.'}
        </span>
      </span>
      {install ? (
        <button type="button" className="icon-btn plain" aria-label="Cerrar" onClick={close} style={{ width: 32, height: 32 }}><Icon name="close" size={16} /></button>
      ) : (
        <button type="button" className="btn dark small" onClick={async () => setState(await enablePush(uid))}>Activar</button>
      )}
    </div>
  );
}
