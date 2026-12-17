import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { groupColor, useAuth, useGroups, useLive, useNow } from '../lib/hooks';
import { expand, useEventsOf, type Occurrence } from '../lib/events';
import { addDays, clock, dateToWall, elapsed, relativeDay, shortDay, timeOf, today } from '../lib/time';
import { BottomNav, Icon, Ring } from '../components/ui';
import { enablePush, isIOS, pushState, saveToken, type PushState } from '../lib/push';
import { useChildren, useLastLog, useMeds, useMedsAt, pregnancyWeek, trackedOf } from '../lib/kids';
import { useCares, usePets } from '../lib/pets';
import { CareAttention } from '../components/Cares';
import { RemindersSection } from '../components/Reminders';
import { TYPE_LABEL, type Child, type Group, type Pet } from '../lib/types';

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
            <Hero now={now} todays={todays} next={nextToday} kidGroups={kidGroups} />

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

function Hero({ now, todays, next, kidGroups }: { now: Date; todays: Occurrence[]; next: Occurrence | null; kidGroups: Group[] }) {
  const t = today(now);
  const [pregnancy, setPregnancy] = useState<{ week: number; day: number } | null>(null);
  const wall = dateToWall(now);
  const mins = Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
  const count = todays.length;
  return (
    <Link to={`/calendario?dia=${t}`} className="hero">
      <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <span className="label">Hoy · {shortDay(t)}</span>
        <span className="big">{count === 0 ? 'Día libre' : count === 1 ? '1 evento' : `${count} eventos`}</span>
        <span><span className="pill">{next ? `Siguiente ${timeOf(next.start)}` : count ? 'Nada más hoy' : 'Sin planes'}</span></span>
        <span style={{ flex: 1, minHeight: 8 }} />
        <span className="ellipsis" style={{ fontWeight: 800, fontSize: 17 }}>{next ? `${next.event.emoji} ${next.event.title}` : clock(now)}</span>
        <span className="label" style={{ marginTop: -6 }}>{next ? 'próximo evento' : 'hora actual'}</span>
      </div>
      {kidGroups.map((g) => <PregnancyProbe key={g.id} gid={g.id} onFound={setPregnancy} />)}
      {pregnancy ? (
        <Ring value={(pregnancy.week * 7 + pregnancy.day) / 280}>
          <div><b style={{ fontSize: 28, letterSpacing: '-0.03em' }}>{pregnancy.week}</b><br /><span style={{ fontSize: 11, color: 'var(--on-navy-2)', fontWeight: 600 }}>semanas</span></div>
        </Ring>
      ) : (
        <Ring value={mins / 1440}>
          <div><span style={{ fontSize: 24 }}>{mins < 7 * 60 || mins > 21 * 60 ? '🌙' : '☀️'}</span><br /><span style={{ fontSize: 11, color: 'var(--on-navy-2)', fontWeight: 600 }}>{Math.round((mins / 1440) * 100)}% del día</span></div>
        </Ring>
      )}
    </Link>
  );
}

function PregnancyProbe({ gid, onFound }: { gid: string; onFound: (w: { week: number; day: number } | null) => void }) {
  const { data } = useChildren(gid);
  const key = data.find((c) => c.status === 'pregnancy' && c.dueDate)?.dueDate ?? '';
  useEffect(() => {
    if (key) onFound(pregnancyWeek(key));
  }, [key, onFound]);
  return null;
}

function TodayRow({ occ, groups, now }: { occ: Occurrence; groups: Group[]; now: string }) {
  const e = occ.event;
  const past = !e.allDay && occ.start < now;
  return (
    <Link to={`/g/${e.groupId}/calendario?dia=${occ.day}`} className="event-row" style={{ opacity: past ? 0.55 : 1 }}>
      <span className="em">
        {e.emoji || '📌'}
        {groups.length > 1 && <span className="gdot" style={{ background: groupColor(groups, e.groupId) }} />}
      </span>
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="item-title ellipsis">{e.title}</span>
        <span className="faint ellipsis" style={{ display: 'block' }}>{e.location || groups.find((g) => g.id === e.groupId)?.name}</span>
      </span>
      <span className="right">
        <span className="time">{e.allDay ? 'Todo el día' : timeOf(occ.start)}</span>
        {past ? <span className="pill grey">Pasado</span> : e.recurrence ? <span className="pill cyan">Se repite</span> : null}
      </span>
    </Link>
  );
}

function KidsToday({ group }: { group: Group }) {
  const { data: kids } = useChildren(group.id);
  return <>{kids.filter((k) => k.status === 'born' && trackedOf(k).feed).map((k) => <BabyRow key={k.id} gid={group.id} child={k} />)}</>;
}

function BabyRow({ gid, child }: { gid: string; child: Child }) {
  const now = useNow();
  const feed = useLastLog(gid, child.id, 'feed');
  const hours = feed ? (now.getTime() - feed.start.toDate().getTime()) / 3600000 : null;
  return (
    <Link to={`/g/${gid}/hijos/${child.id}`} className="event-row">
      <span className="em">🍼</span>
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="item-title ellipsis">{child.name}</span>
        <span className="faint">{feed ? `Última toma ${elapsed(feed.start.toDate(), now)}` : 'Sin tomas apuntadas'}</span>
      </span>
      <span className="right">
        <span className="time">{feed ? clock(feed.start.toDate()) : '—'}</span>
        {hours !== null && <span className={`pill ${hours >= 3 ? 'amber' : 'green'}`}>{hours >= 3 ? 'Toca pronto' : 'Al día'}</span>}
      </span>
    </Link>
  );
}

// ---------- Needs attention ----------

function Attention({ uid, groups }: { uid: string; groups: Group[] }) {
  return (
    <section className="stack attention">
      <h2>Necesita atención</h2>
      <div className="list white">
        <PushRow uid={uid} />
        {groups.filter((g) => g.adminIds.includes(uid)).map((g) => <JoinRows key={g.id} group={g} />)}
        {groups.filter((g) => g.modules.includes('kids')).map((g) => <MedRows key={g.id} gid={g.id} />)}
        {groups.filter((g) => g.modules.includes('pets')).map((g) => <PetRows key={g.id} group={g} />)}
      </div>
    </section>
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
  const { data: pets } = usePets(group.id);
  const { data: cares } = useCares(group.id);
  return (
    <>
      <CareAttention group={group} cares={cares} pets={pets} />
      {pets.map((p) => <PetMeds key={p.id} gid={group.id} pet={p} />)}
    </>
  );
}

function PetMeds({ gid, pet }: { gid: string; pet: Pet }) {
  const now = useNow();
  const { data: meds } = useMedsAt(`groups/${gid}/pets/${pet.id}`);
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
            <Link to={`/g/${gid}/mascotas/${pet.id}`} className="btn secondary small">Ver</Link>
          </div>
        );
      })}
    </>
  );
}

function MedRows({ gid }: { gid: string }) {
  const { data: kids } = useChildren(gid);
  return <>{kids.filter((k) => k.status === 'born').map((k) => <ChildMeds key={k.id} gid={gid} child={k} />)}</>;
}

function ChildMeds({ gid, child }: { gid: string; child: Child }) {
  const now = useNow();
  const { data: meds } = useMeds(gid, child.id);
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
              <span className="faint">{child.name}{m.dose ? ` · ${m.dose}` : ''}</span>
            </span>
            <Link to={`/g/${gid}/hijos/${child.id}`} className="btn secondary small">Ver</Link>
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
