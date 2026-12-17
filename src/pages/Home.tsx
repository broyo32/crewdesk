import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { groupColor, useAuth, useGroups, useLive, useNow } from '../lib/hooks';
import { expand, useEventsOf } from '../lib/events';
import { addDays, capitalize, clock, elapsed, longDay, relativeDay, timeOf, today, weekday, WEEKDAYS_SHORT, parseDay } from '../lib/time';
import { BottomNav, Icon } from '../components/ui';
import { enablePush, isIOS, pushState, saveToken, type PushState } from '../lib/push';
import { useChildren, useLastLog, useMeds, pregnancyWeek } from '../lib/kids';
import type { Child, Group } from '../lib/types';

export const HOME_NAV = [
  { to: '/', label: 'Inicio', icon: 'home', end: true },
  { to: '/calendario', label: 'Calendario', icon: 'calendar' },
  { to: '/perfil', label: 'Perfil', icon: 'user' },
];

export function Home() {
  const { user, profile } = useAuth();
  const { groups, loading } = useGroups();
  const now = useNow();
  const t = today(now);
  const ids = useMemo(() => groups.map((g) => g.id), [groups]);
  const { events } = useEventsOf(ids);
  const week = useMemo(() => expand(events, t, addDays(t, 13), user!.uid), [events, t, user]);
  const todays = week.filter((o) => o.day === t);
  const upcoming = week.filter((o) => o.day > t).slice(0, 4);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(t, i - weekday(t)));
  const kidGroups = groups.filter((g) => g.modules.includes('kids'));

  return (
    <>
      <main className="screen">
        <header className="row between">
          <div>
            <p className="faint">{capitalize(longDay(t))}</p>
            <h1>Hola{profile?.name ? `, ${profile.name}` : ''}</h1>
          </div>
          <Link to="/perfil" className="icon-btn" aria-label="Perfil" style={{ borderRadius: '50%', background: profile?.color, color: '#fff', fontWeight: 800 }}>
            {(profile?.name || '?').slice(0, 1).toUpperCase()}
          </Link>
        </header>

        <PushBanner uid={user!.uid} />
        {groups.filter((g) => g.adminIds.includes(user!.uid)).map((g) => <JoinRequestsNotice key={g.id} group={g} />)}

        <section className="stack">
          <h2>Tus CrewDesks</h2>
          {loading ? null : groups.length === 0 ? (
            <div className="card stack" style={{ alignItems: 'flex-start' }}>
              <h3>Crea vuestro primer CrewDesk</h3>
              <p className="muted small">Uno para los dos: calendario compartido, lista de la compra y todo lo del bebé. Después invitas a tu pareja con un enlace.</p>
              <Link className="btn" to="/nuevo"><Icon name="plus" /> Crear CrewDesk</Link>
            </div>
          ) : (
            <div className="chips" style={{ paddingBottom: 2 }}>
              {groups.map((g) => (
                <GroupCard key={g.id} group={g} color={groupColor(groups, g.id)} />
              ))}
              <Link to="/nuevo" className="card flat" style={{ width: 92, flex: 'none', display: 'grid', placeItems: 'center', textDecoration: 'none', borderStyle: 'dashed' }} aria-label="Crear CrewDesk">
                <Icon name="plus" size={26} />
              </Link>
            </div>
          )}
        </section>

        {groups.length > 0 && (
          <section className="stack">
            <div className="row between">
              <h2>Calendario</h2>
              <Link to="/calendario" className="small" style={{ fontWeight: 600, color: 'var(--accent)' }}>Ver todo</Link>
            </div>
            <Link to="/calendario" className="card" style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="month" style={{ gap: 0 }}>
                {weekDays.map((d, i) => {
                  const dots = [...new Set(week.filter((o) => o.day === d).map((o) => o.event.groupId))];
                  return (
                    <div key={d} className="center" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '4px 0', borderRadius: 10, background: d === t ? 'var(--ink)' : undefined, color: d === t ? 'var(--bg)' : undefined }}>
                      <span className="faint" style={{ color: 'inherit', opacity: 0.7 }}>{WEEKDAYS_SHORT[i]}</span>
                      <b>{parseDay(d).d}</b>
                      <span className="dots" style={{ display: 'flex', gap: 2, minHeight: 6 }}>
                        {dots.slice(0, 3).map((gid) => <span key={gid} className="dot" style={{ width: 6, height: 6, background: groupColor(groups, gid) }} />)}
                      </span>
                    </div>
                  );
                })}
              </div>
              {upcoming.length === 0 && todays.length === 0 ? (
                <p className="faint">Nada en las próximas dos semanas.</p>
              ) : (
                upcoming.map((o) => (
                  <div key={o.event.id + o.start} className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
                    <span className="dot" style={{ background: groupColor(groups, o.event.groupId) }} />
                    <span className="grow ellipsis">{o.event.emoji ? `${o.event.emoji} ` : ''}{o.event.title}</span>
                    <span className="faint">{relativeDay(o.day, now)}{o.event.allDay ? '' : ` · ${timeOf(o.start)}`}</span>
                  </div>
                ))
              )}
            </Link>
          </section>
        )}

        {groups.length > 0 && (
          <section className="stack">
            <h2>Hoy</h2>
            {todays.length === 0 && kidGroups.length === 0 && <p className="empty card flat">Hoy no hay nada en el calendario. ¡Día libre!</p>}
            {todays.length > 0 && (
              <div className="list">
                {todays.map((o) => (
                  <Link key={o.event.id + o.start} to={`/g/${o.event.groupId}/calendario?dia=${o.day}`} className="event-row" style={{ textDecoration: 'none' }}>
                    <span className="bar" style={{ background: groupColor(groups, o.event.groupId) }} />
                    <span className="time">{o.event.allDay ? 'Todo el día' : timeOf(o.start)}</span>
                    <span className="grow ellipsis">{o.event.emoji ? `${o.event.emoji} ` : ''}{o.event.title}</span>
                  </Link>
                ))}
              </div>
            )}
            {kidGroups.map((g) => <KidsToday key={g.id} group={g} />)}
          </section>
        )}
      </main>
      <BottomNav items={HOME_NAV} />
    </>
  );
}

function GroupCard({ group, color }: { group: Group; color: string }) {
  return (
    <Link to={`/g/${group.id}`} className="card" style={{ width: 150, flex: 'none', textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span className="emoji-badge" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }}>{group.emoji || '🏠'}</span>
      <b className="ellipsis">{group.name}</b>
      <span className="faint">{group.memberIds.length === 1 ? 'Solo tú' : `${group.memberIds.length} miembros`}</span>
    </Link>
  );
}

function KidsToday({ group }: { group: Group }) {
  const { data: kids } = useChildren(group.id);
  return (
    <>
      {kids.map((k) => (k.status === 'born' ? <BabyStatus key={k.id} gid={group.id} child={k} /> : <PregnancyStatus key={k.id} gid={group.id} child={k} />))}
    </>
  );
}

function PregnancyStatus({ gid, child }: { gid: string; child: Child }) {
  if (!child.dueDate) return null;
  const w = pregnancyWeek(child.dueDate);
  return (
    <Link to={`/g/${gid}/hijos/${child.id}`} className="banner accent" style={{ textDecoration: 'none' }}>
      <span style={{ fontSize: 28 }}>🤰</span>
      <div className="grow">
        <b>{child.name}: semana {w.week}+{w.day}</b>
        <p className="small muted">{w.daysLeft > 0 ? `Faltan ${w.daysLeft} días para la fecha prevista` : 'Ya está aquí la fecha prevista'}</p>
      </div>
    </Link>
  );
}

function BabyStatus({ gid, child }: { gid: string; child: Child }) {
  const now = useNow();
  const feed = useLastLog(gid, child.id, 'feed');
  const { data: meds } = useMeds(gid, child.id);
  const due = meds.filter((m) => m.nextDoseAt && m.nextDoseAt.toDate().getTime() - now.getTime() < 3 * 3600000);
  return (
    <Link to={`/g/${gid}/hijos/${child.id}`} className="card" style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="row">
        <span style={{ fontSize: 24 }}>👶</span>
        <b className="grow">{child.name}</b>
        <Icon name="chevron" size={18} />
      </div>
      <p className="small muted">🍼 Última toma: {feed ? `${elapsed(feed.start.toDate(), now)} (${clock(feed.start.toDate())})` : 'sin registrar'}</p>
      {due.map((m) => (
        <p key={m.id} className="small" style={{ color: 'var(--accent)', fontWeight: 600 }}>💊 {m.name}: {clock(m.nextDoseAt!.toDate())}</p>
      ))}
    </Link>
  );
}

function JoinRequestsNotice({ group }: { group: Group }) {
  const { data } = useLive<{ id: string; name: string }>(collection(db, 'groups', group.id, 'joinRequests'), [group.id]);
  if (!data.length) return null;
  return (
    <Link to={`/g/${group.id}/ajustes`} className="banner blue" style={{ textDecoration: 'none' }}>
      <Icon name="user" />
      <div className="grow">
        <b>{data.map((r) => r.name).join(', ')} quiere unirse a {group.name}</b>
        <p className="small muted">Toca para aceptar</p>
      </div>
    </Link>
  );
}

function PushBanner({ uid }: { uid: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('pushDismissed') === '1');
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

  if (state === 'needs-install') {
    return (
      <div className="banner blue">
        <Icon name="share" />
        <div className="grow stack" style={{ gap: 4 }}>
          <b>Instala CrewDesk para recibir avisos</b>
          <p className="small muted">
            {isIOS()
              ? 'En Safari, pulsa el botón Compartir y luego «Añadir a pantalla de inicio». Abre CrewDesk desde ese icono.'
              : 'Añade esta web a la pantalla de inicio desde el menú del navegador.'}
          </p>
        </div>
        <button type="button" className="icon-btn plain" aria-label="Cerrar" onClick={close}><Icon name="close" size={18} /></button>
      </div>
    );
  }
  return (
    <div className="banner accent">
      <Icon name="bell" />
      <div className="grow stack" style={{ gap: 8 }}>
        <b>Activa los avisos</b>
        <p className="small muted">Te avisaremos de citas, medicación y de lo que añada tu pareja.</p>
        <div className="row">
          <button type="button" className="btn small" onClick={async () => setState(await enablePush(uid))}>Activar</button>
          <button type="button" className="btn ghost small" onClick={close}>Ahora no</button>
        </div>
      </div>
    </div>
  );
}
