import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useGroups, useLive, useLiveDoc, useNow } from '../lib/hooks';
import { rights, type ChildPart } from '../lib/sharing';
import { saveDetails, setShare, useDetails } from '../lib/shared';
import { ShareSection } from '../components/Share';
import { useLastLog, pregnancyWeek, age, stageOf, trackedOf, TRACK_ALL, TRACK_NONE } from '../lib/kids';
import { addDays, clock, elapsedShort, relativeDay, shortDay, today, wallToDate, dateToWall } from '../lib/time';
import { DetailHeader, Icon, Ring, Sheet, useToast } from '../components/ui';
import { WeekSchedule } from '../components/WeekSchedule';
import { useKidLook } from '../lib/kidLooks';
import { defaultEmoji, KID_COLORS, KID_EMOJIS } from '../lib/kidLook';
import { GrowthList, GrowthSheet, MedSheet, MedsDue, UpcomingFor } from '../components/Health';
import type { BabyLog, Child, ChecklistItem, Group, Growth, LogType, Tracked } from '../lib/types';

/** Where the child is seen from, and what this person may do with it. */
interface Ctx {
  /** CrewDesk the screen is opened from. */
  viewGid: string;
  /** CrewDesks of mine where this child can be seen (home + shared). */
  visibleIn: string[];
  /** Member of the child's home CrewDesk: can do everything, incl. sharing. */
  full: boolean;
  can: Record<ChildPart, { read: boolean; write: boolean }>;
}

export function ChildPage() {
  const viewGroup = useOutletContext<Group>();
  const { user } = useAuth();
  const { groups } = useGroups();
  const { cid } = useParams();
  const [params] = useSearchParams();
  const homeGid = params.get('casa') || viewGroup.id;
  const homeGroup = groups.find((g) => g.id === homeGid);
  const { data: child, loading } = useLiveDoc<Child>(`groups/${homeGid}/children/${cid}`);
  const [tab, setTab] = useState<'main' | 'week' | 'health' | 'info' | null>(null);
  const look = useKidLook(cid);
  const back = `/g/${viewGroup.id}/hijos`;
  if (loading) return null;
  if (!child) return <Navigate to={back} replace />;
  const pregnancy = child.status === 'pregnancy';
  const full = !!homeGroup;
  const uid = user!.uid;
  const ctx: Ctx = {
    viewGid: viewGroup.id,
    visibleIn: [homeGid, ...Object.keys(child.shares ?? {})],
    full,
    can: { daily: rights(child.access, 'daily', uid, full), health: rights(child.access, 'health', uid, full), info: rights(child.access, 'info', uid, full) },
  };
  // Paths use the home CrewDesk; names come from both CrewDesks.
  const group: Group = { ...viewGroup, id: homeGid, memberNames: { ...(homeGroup?.memberNames ?? {}), ...viewGroup.memberNames } };
  const current = tab ?? (ctx.can.daily.read ? 'main' : 'health');

  return (
    <main className="screen">
      <DetailHeader title={`${look?.emoji ?? defaultEmoji(child)} ${child.name}`} back={back} />
      {homeGid !== viewGroup.id && (
        <p className="faint" style={{ textAlign: 'center', marginTop: -8 }}>Compartido desde {homeGroup ? `${homeGroup.emoji} ${homeGroup.name}` : child.homeLabel ?? 'otro CrewDesk'}{!full && !Object.values(ctx.can).some((c) => c.write) ? ' · solo ver' : ''}</p>
      )}
      <div className="seg">
        {ctx.can.daily.read && <button type="button" className={current === 'main' ? 'on' : ''} onClick={() => setTab('main')}>{pregnancy ? 'Embarazo' : 'Día a día'}</button>}
        {!pregnancy && <button type="button" className={current === 'week' ? 'on' : ''} onClick={() => setTab('week')}>Horario</button>}
        <button type="button" className={current === 'health' ? 'on' : ''} onClick={() => setTab('health')}>{pregnancy ? 'Citas' : 'Salud'}</button>
        <button type="button" className={current === 'info' ? 'on' : ''} onClick={() => setTab('info')}>Ficha</button>
      </div>
      {current === 'main' && ctx.can.daily.read && (pregnancy ? <Pregnancy group={group} child={child} ctx={ctx} /> : <Daily group={group} child={child} ctx={ctx} />)}
      {current === 'week' && !pregnancy && <WeekSchedule childId={child.id} look={look ?? { id: child.id, name: child.name, emoji: defaultEmoji(child), color: KID_COLORS[0] }} visibleIn={ctx.visibleIn} defaultGid={ctx.viewGid} />}
      {current === 'health' && <Health group={group} child={child} ctx={ctx} />}
      {current === 'info' && <Info group={group} child={child} ctx={ctx} homeGroup={homeGroup} />}
    </main>
  );
}

// ---------- Pregnancy ----------

function Pregnancy({ group, child, ctx }: { group: Group; child: Child & { id: string }; ctx: Ctx }) {
  const ro = !ctx.can.daily.write;
  const w = pregnancyWeek(child.dueDate!);
  const pct = Math.min(100, Math.max(0, ((w.week * 7 + w.day) / 280) * 100));
  const q = useMemo(() => query(collection(db, 'groups', group.id, 'children', child.id, 'checklist'), orderBy('order')), [group.id, child.id]);
  const { data: list } = useLive<ChecklistItem>(q, [q]);
  const [text, setText] = useState('');
  const [born, setBorn] = useState(false);
  const left = list.filter((i) => !i.done).length;

  return (
    <>
      <div className="hero">
        <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="label">Semana de embarazo</span>
          <span className="big">{w.week}+{w.day}</span>
          <span><span className="pill">Trimestre {w.week < 14 ? 1 : w.week < 28 ? 2 : 3}</span></span>
          <span style={{ flex: 1, minHeight: 8 }} />
          <span style={{ fontWeight: 800, fontSize: 17 }}>{w.daysLeft > 0 ? `Faltan ${w.daysLeft} días` : '¡Ya es la fecha!'}</span>
          <span className="label" style={{ marginTop: -6 }}>Fecha prevista: {shortDay(child.dueDate!)}</span>
        </div>
        <Ring value={pct / 100}>
          <div><b style={{ fontSize: 24, letterSpacing: '-0.03em' }}>{Math.round(pct)}%</b><br /><span style={{ fontSize: 11, color: 'var(--on-navy-2)', fontWeight: 600 }}>completado</span></div>
        </Ring>
      </div>
      <UpcomingFor visibleIn={ctx.visibleIn} defaultGid={ctx.viewGid} link={{ childId: child.id }} emoji="🩺" label="Próximas citas" />

      <section className="stack">
        <h2>Cosas para el bebé {list.length > 0 && `· faltan ${left}`}</h2>
        <div className="list">
          {list.map((i) => (
            <div key={i.id} className="shop-item">
              <label>
                <input type="checkbox" className="round-check" checked={i.done} disabled={ro} onChange={() => updateDoc(doc(db, 'groups', group.id, 'children', child.id, 'checklist', i.id), { done: !i.done })} />
                <span className="grow" style={{ textDecoration: i.done ? 'line-through' : undefined, color: i.done ? 'var(--ink-3)' : undefined }}>{i.text}</span>
              </label>
              {!ro && <button type="button" className="icon-btn plain" aria-label={`Eliminar ${i.text}`} style={{ color: 'var(--ink-3)' }} onClick={() => deleteDoc(doc(db, 'groups', group.id, 'children', child.id, 'checklist', i.id))}><Icon name="trash" size={18} /></button>}
            </div>
          ))}
        </div>
        {!ro && <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            await addDoc(collection(db, 'groups', group.id, 'children', child.id, 'checklist'), { text: text.trim(), done: false, order: list.length });
            setText('');
          }}
        >
          <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Añadir cosa…" aria-label="Añadir cosa" />
          <button className="round-add" style={{ width: 50, height: 50, boxShadow: 'none' }} aria-label="Añadir"><Icon name="plus" size={22} stroke={2.4} /></button>
        </form>}
      </section>

      {ctx.full && <button type="button" className="btn" onClick={() => setBorn(true)}>🎉 ¡Ha nacido!</button>}
      {born && <BornSheet group={group} child={child} onClose={() => setBorn(false)} />}
    </>
  );
}

function BornSheet({ group, child, onClose }: { group: Group; child: Child & { id: string }; onClose: () => void }) {
  const [name, setName] = useState(child.name);
  const [date, setDate] = useState(today());
  return (
    <Sheet title="¡Enhorabuena! 🎉" onClose={onClose}>
      <label className="field">Nombre<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field">Fecha de nacimiento<input type="date" className="input" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label>
      <button
        type="button"
        className="btn block"
        onClick={async () => {
          await updateDoc(doc(db, 'groups', group.id, 'children', child.id), { status: 'born', birthDate: date, name: name.trim() || child.name });
          onClose();
        }}
      >
        Guardar
      </button>
    </Sheet>
  );
}

// ---------- Daily (feeds, diapers, sleep) ----------

function Daily({ group, child, ctx }: { group: Group; child: Child & { id: string }; ctx: Ctx }) {
  const { user, profile } = useAuth();
  const ro = !ctx.can.daily.write;
  const toast = useToast();
  const now = useNow(20000);
  const feed = useLastLog(group.id, child.id, 'feed');
  const diaper = useLastLog(group.id, child.id, 'diaper');
  const sleep = useLastLog(group.id, child.id, 'sleep');
  const sleeping = sleep && !sleep.end;
  const tr = trackedOf(child);
  const count = Number(tr.feed) + Number(tr.diaper) + Number(tr.sleep);
  const [sheet, setSheet] = useState<LogType | null>(null);
  const since = useMemo(() => Timestamp.fromDate(wallToDate(`${addDays(today(), -1)}T00:00`)), []);
  const q = useMemo(() => query(collection(db, 'groups', group.id, 'children', child.id, 'logs'), where('start', '>=', since), orderBy('start', 'desc'), limit(60)), [group.id, child.id, since]);
  const { data: logs } = useLive<BabyLog>(q, [q]);
  const shown = logs.filter((l) => tr[l.type]);
  const name = (uid: string, fallback?: string) => (uid === user!.uid ? 'tú' : group.memberNames?.[uid] ?? fallback ?? '');
  const logsRef = collection(db, 'groups', group.id, 'children', child.id, 'logs');

  async function log(data: Partial<BabyLog>, at: Date) {
    const ref = await addDoc(logsRef, { ...data, start: Timestamp.fromDate(at), end: null, by: user!.uid, byName: profile?.name ?? '' });
    setSheet(null);
    toast({ text: 'Apuntado', action: { label: 'Deshacer', run: () => deleteDoc(ref) } });
  }

  async function toggleSleep() {
    if (sleeping) await updateDoc(doc(logsRef, sleep!.id), { end: Timestamp.now() });
    else await log({ type: 'sleep' }, new Date());
  }

  return (
    <>
      {count > 0 && (
      <div className="stat-grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
        {tr.feed && (
        <div className="stat">
          <span className="faint">🍼 Toma</span>
          <span className="big">{feed ? elapsedShort(feed.start.toDate(), now) : '—'}</span>
          <span className="faint ellipsis">{feed ? `${feedText(feed)} · ${name(feed.by, feed.byName)}` : 'sin registrar'}</span>
          {!ro && <button type="button" className="btn small" onClick={() => setSheet('feed')}>+ Toma</button>}
        </div>
        )}
        {tr.diaper && (
        <div className="stat">
          <span className="faint">🧷 Pañal</span>
          <span className="big">{diaper ? elapsedShort(diaper.start.toDate(), now) : '—'}</span>
          <span className="faint ellipsis">{diaper ? `${diaperText(diaper)} · ${name(diaper.by, diaper.byName)}` : 'sin registrar'}</span>
          {!ro && <button type="button" className="btn small" onClick={() => setSheet('diaper')}>+ Pañal</button>}
        </div>
        )}
        {tr.sleep && (
        <div className={`stat ${sleeping ? 'live' : ''}`}>
          <span className="faint">🌙 Sueño</span>
          <span className="big">{sleeping ? elapsedShort(sleep!.start.toDate(), now) : sleep?.end ? elapsedShort(sleep.end.toDate(), now) : '—'}</span>
          <span className="faint ellipsis">{sleeping ? 'durmiendo' : sleep?.end ? 'despierto' : 'sin registrar'}</span>
          {!ro && <button type="button" className={`btn small ${sleeping ? 'secondary' : ''}`} onClick={toggleSleep}>{sleeping ? 'Despertó' : 'Se durmió'}</button>}
        </div>
        )}
      </div>
      )}

      {(stageOf(child) === 'kid' || count === 0) && (
        <UpcomingFor visibleIn={ctx.visibleIn} defaultGid={ctx.viewGid} link={{ childId: child.id }} emoji="📌" label="Hoy y mañana" days={1} empty="Nada para hoy ni mañana." />
      )}

      {ctx.can.health.read && <MedsDue group={group} base={`groups/${group.id}/children/${child.id}`} readOnly={!ctx.can.health.write} />}

      {count > 0 && (
      <section className="stack">
        <h2>Hoy y ayer</h2>
        {shown.length === 0 ? (
          <p className="empty tile">Todavía no hay nada apuntado.</p>
        ) : (
          <div className="list">
            {shown.map((l) => (
              <div key={l.id} className="event-row" style={{ paddingRight: 6 }}>
                <span className="em">{l.type === 'feed' ? '🍼' : l.type === 'diaper' ? '🧷' : '🌙'}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="item-title ellipsis">
                    {l.type === 'feed' ? feedText(l) : l.type === 'diaper' ? diaperText(l) : `Sueño${l.end ? ` hasta ${clock(l.end.toDate())}` : ''}`}
                  </span>
                  <span className="faint">{relativeDay(dateToWall(l.start.toDate()).slice(0, 10), now)} · {name(l.by, l.byName)}</span>
                </span>
                <span className="right">
                  <span className="time">{clock(l.start.toDate())}</span>
                  {l.type === 'sleep' && !l.end && <span className="pill cyan">En curso</span>}
                </span>
                {!ro && <button type="button" className="icon-btn plain" style={{ color: 'var(--ink-3)', width: 36 }} aria-label="Eliminar registro" onClick={() => deleteDoc(doc(logsRef, l.id))}><Icon name="trash" size={18} /></button>}
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {sheet && <LogSheet type={sheet} onClose={() => setSheet(null)} onSave={log} />}
    </>
  );
}

const feedText = (l: BabyLog) => (l.ml ? `Biberón ${l.ml} ml` : l.side === 'L' ? 'Pecho izq.' : l.side === 'R' ? 'Pecho dcho.' : 'Toma');
const diaperText = (l: BabyLog) => ({ wet: 'Pis', dirty: 'Caca', both: 'Pis y caca' })[l.diaper ?? 'wet'];

function LogSheet({ type, onClose, onSave }: { type: LogType; onClose: () => void; onSave: (d: Partial<BabyLog>, at: Date) => void }) {
  const [when, setWhen] = useState(dateToWall(new Date()).slice(11, 16));
  const [ml, setMl] = useState('120');
  const at = () => {
    const d = wallToDate(`${today()}T${when}`);
    return d.getTime() > Date.now() + 60000 ? new Date(d.getTime() - 86400000) : d;
  };
  return (
    <Sheet title={type === 'feed' ? 'Toma' : 'Pañal'} onClose={onClose}>
      <label className="field">Hora<input type="time" className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
      {type === 'feed' ? (
        <>
          <div className="row">
            <button type="button" className="btn secondary grow" onClick={() => onSave({ type: 'feed', side: 'L', ml: null }, at())}>Pecho izq.</button>
            <button type="button" className="btn secondary grow" onClick={() => onSave({ type: 'feed', side: 'R', ml: null }, at())}>Pecho dcho.</button>
          </div>
          <div className="row">
            <input type="number" inputMode="numeric" className="input" style={{ width: 110 }} value={ml} onChange={(e) => setMl(e.target.value)} aria-label="Mililitros" />
            <span>ml</span>
            <button type="button" className="btn grow" onClick={() => onSave({ type: 'feed', side: null, ml: Number(ml) || null }, at())}>Biberón</button>
          </div>
        </>
      ) : (
        <div className="row">
          <button type="button" className="btn secondary grow" onClick={() => onSave({ type: 'diaper', diaper: 'wet' }, at())}>Pis</button>
          <button type="button" className="btn secondary grow" onClick={() => onSave({ type: 'diaper', diaper: 'dirty' }, at())}>Caca</button>
          <button type="button" className="btn secondary grow" onClick={() => onSave({ type: 'diaper', diaper: 'both' }, at())}>Ambos</button>
        </div>
      )}
    </Sheet>
  );
}

// ---------- Health ----------

function Health({ group, child, ctx }: { group: Group; child: Child & { id: string }; ctx: Ctx }) {
  const h = ctx.can.health;
  const [addMed, setAddMed] = useState(false);
  const [addGrowth, setAddGrowth] = useState(false);
  const q = useMemo(() => (h.read ? query(collection(db, 'groups', group.id, 'children', child.id, 'growth'), orderBy('date', 'desc')) : null), [group.id, child.id, h.read]);
  const { data: growth } = useLive<Growth>(q, [q]);
  const pregnancy = child.status === 'pregnancy';

  return (
    <>
      <UpcomingFor visibleIn={ctx.visibleIn} defaultGid={ctx.viewGid} link={{ childId: child.id }} emoji={pregnancy ? '🩺' : '💉'} label={pregnancy ? 'Citas y ecografías' : 'Citas, revisiones y vacunas'} />
      {!pregnancy && h.read && (
        <>
          <MedsDue group={group} base={`groups/${group.id}/children/${child.id}`} readOnly={!h.write} />
          {h.write && <button type="button" className="btn secondary" onClick={() => setAddMed(true)}><Icon name="plus" size={18} /> Añadir medicación</button>}
          <section className="stack">
            <div className="row between">
              <h2>Peso y altura</h2>
              {h.write && <button type="button" className="btn small secondary" onClick={() => setAddGrowth(true)}>Añadir</button>}
            </div>
            {growth.length === 0 ? <p className="empty tile">Sin medidas todavía</p> : <GrowthList list={growth} base={`groups/${group.id}/children/${child.id}`} readOnly={!h.write} />}
          </section>
        </>
      )}
      {addMed && <MedSheet base={`groups/${group.id}/children/${child.id}`} onClose={() => setAddMed(false)} />}
      {addGrowth && <GrowthSheet base={`groups/${group.id}/children/${child.id}`} onClose={() => setAddGrowth(false)} />}
    </>
  );
}

// ---------- Info ----------

function Info({ group, child, ctx, homeGroup }: { group: Group; child: Child & { id: string }; ctx: Ctx; homeGroup?: Group }) {
  const toast = useToast();
  const nav = useNavigate();
  const base = `groups/${group.id}/children/${child.id}`;
  const info = ctx.can.info;
  const { data: details, loading } = useDetails(info.read ? base : null, child, 'children');
  const pregnancy = child.status === 'pregnancy';
  if (info.read && loading) return null;
  return (
    <>
      {!pregnancy && child.birthDate && <p className="muted">{age(child.birthDate)}</p>}
      {ctx.full && <LookPicker group={group} child={child} />}
      {!pregnancy && ctx.full && <Tracking group={group} child={child} />}
      <InfoForm key={JSON.stringify(details)} child={child} details={details} showDetails={info.read} canEditMain={ctx.full} canEditDetails={info.write} onSave={async (main, det) => {
        if (ctx.full) await updateDoc(doc(db, base), { ...main, name: main.name.trim() || child.name, dueDate: main.dueDate || null, birthDate: main.birthDate || null });
        if (info.write) await saveDetails(base, 'children', det);
        toast({ text: 'Ficha guardada' });
      }} />
      {ctx.full && homeGroup && <ShareSection kind="children" home={homeGroup} id={child.id} name={child.name} shares={child.shares} />}
      {ctx.full && (
        <button type="button" className="btn danger" onClick={async () => {
          if (!confirm(`¿Eliminar la ficha de ${child.name}? Se perderán sus registros.`)) return;
          for (const gid of Object.keys(child.shares ?? {})) await setShare('children', homeGroup!, child.id, child.shares, { id: gid, memberIds: [] }, null).catch(() => {});
          await deleteDoc(doc(db, base));
          nav(`/g/${ctx.viewGid}/hijos`);
        }}>Eliminar ficha</button>
      )}
    </>
  );
}

function InfoForm({ child, details, showDetails, canEditMain, canEditDetails, onSave }: { child: Child; details: Record<string, string>; showDetails: boolean; canEditMain: boolean; canEditDetails: boolean; onSave: (main: { name: string; dueDate: string; birthDate: string }, det: Record<string, string>) => Promise<void> }) {
  const [main, setMain] = useState({ name: child.name, dueDate: child.dueDate ?? '', birthDate: child.birthDate ?? '' });
  const [d, setD] = useState({
    allergies: details.allergies ?? '',
    bloodType: details.bloodType ?? '',
    pediatrician: details.pediatrician ?? '',
    school: details.school ?? '',
    clothesSize: details.clothesSize ?? '',
    shoeSize: details.shoeSize ?? '',
  });
  const setM = (k: keyof typeof main) => (e: React.ChangeEvent<HTMLInputElement>) => setMain({ ...main, [k]: e.target.value });
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  const pregnancy = child.status === 'pregnancy';
  const ro = !canEditDetails;
  return (
    <>
      <label className="field">Nombre<input className="input" value={main.name} onChange={setM('name')} readOnly={!canEditMain} /></label>
      {pregnancy ? (
        <label className="field">Fecha prevista de parto<input type="date" className="input" value={main.dueDate} onChange={setM('dueDate')} readOnly={!canEditMain} /></label>
      ) : (
        <label className="field">Fecha de nacimiento<input type="date" className="input" value={main.birthDate} onChange={setM('birthDate')} readOnly={!canEditMain} /></label>
      )}
      {showDetails && (
        <>
          <label className="field">Alergias<input className="input" value={d.allergies} onChange={set('allergies')} placeholder="Ninguna conocida" readOnly={ro} /></label>
          <label className="field">Grupo sanguíneo<input className="input" value={d.bloodType} onChange={set('bloodType')} placeholder="Ej. A+" readOnly={ro} /></label>
          <label className="field">{pregnancy ? 'Matrona / ginecóloga' : 'Pediatra'}<input className="input" value={d.pediatrician} onChange={set('pediatrician')} placeholder="Nombre y teléfono" readOnly={ro} /></label>
          {!pregnancy && (
            <>
              <label className="field">Colegio o guardería<input className="input" value={d.school} onChange={set('school')} placeholder="Nombre y teléfono" readOnly={ro} /></label>
              <div className="row">
                <label className="field grow">Talla de ropa<input className="input" value={d.clothesSize} onChange={set('clothesSize')} readOnly={ro} /></label>
                <label className="field grow">Pie<input className="input" value={d.shoeSize} onChange={set('shoeSize')} readOnly={ro} /></label>
              </div>
            </>
          )}
        </>
      )}
      {!showDetails && <p className="faint">El resto de la ficha no se comparte con este CrewDesk.</p>}
      {(canEditMain || canEditDetails) && <button type="button" className="btn" onClick={() => onSave(main, d)}>Guardar ficha</button>}
    </>
  );
}

/** Emoji and colour of the child, used on the calendar and the lists. Saves on tap. */
function LookPicker({ group, child }: { group: Group; child: Child & { id: string } }) {
  const look = useKidLook(child.id);
  const ref = doc(db, 'groups', group.id, 'children', child.id);
  const emoji = look?.emoji ?? defaultEmoji(child);
  const color = look?.color ?? KID_COLORS[0];
  const emojis = [...new Set([defaultEmoji(child), ...KID_EMOJIS])];
  return (
    <section className="stack">
      <h2>Color y emoticono</h2>
      <p className="faint" style={{ marginTop: -6 }}>Así se distinguen sus actividades en el calendario y en el inicio.</p>
      <div className="row wrap" role="group" aria-label="Color">
        {KID_COLORS.map((c) => (
          <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => updateDoc(ref, { color: c })} style={{ width: 34, height: 34, borderRadius: '50%', background: c, border: 0, cursor: 'pointer', boxShadow: c === color ? `0 0 0 3px var(--surface), 0 0 0 5px ${c}` : 'none' }} />
        ))}
      </div>
      <div className="emoji-row" role="group" aria-label="Emoticono">
        {emojis.map((e) => (
          <button key={e} type="button" className={e === emoji ? 'on' : ''} aria-pressed={e === emoji} onClick={() => updateDoc(ref, { emoji: e })}>{e}</button>
        ))}
      </div>
    </section>
  );
}

const TRACK_ROWS: { key: keyof Tracked; label: string }[] = [
  { key: 'feed', label: '🍼 Tomas (pecho o biberón)' },
  { key: 'diaper', label: '🧷 Pañales' },
  { key: 'sleep', label: '🌙 Sueño y siestas' },
];

/** Baby / kid stage and which daily trackers are shown. Saves on every change. */
function Tracking({ group, child }: { group: Group; child: Child & { id: string } }) {
  const toast = useToast();
  const stage = stageOf(child);
  const tr = trackedOf(child);
  const ref = doc(db, 'groups', group.id, 'children', child.id);
  async function setStage(s: 'baby' | 'kid') {
    if (s === stage) return;
    await updateDoc(ref, { stage: s, track: s === 'kid' ? TRACK_NONE : TRACK_ALL });
    toast({ text: s === 'kid' ? 'Ahora es niño: sin tomas, pañales ni siestas' : 'Ahora es bebé: con tomas, pañales y siestas' });
  }
  return (
    <section className="stack">
      <h2>Etapa</h2>
      <div className="seg">
        <button type="button" className={stage === 'baby' ? 'on' : ''} onClick={() => setStage('baby')}>Bebé</button>
        <button type="button" className={stage === 'kid' ? 'on' : ''} onClick={() => setStage('kid')}>Niño</button>
      </div>
      <p className="faint">Qué apuntáis en «Día a día»:</p>
      <div className="list">
        {TRACK_ROWS.map((r) => (
          <label key={r.key} className="item" style={{ cursor: 'pointer' }}>
            <span className="grow item-title">{r.label}</span>
            <input type="checkbox" className="switch" checked={tr[r.key]} onChange={(e) => updateDoc(ref, { stage, track: { ...tr, [r.key]: e.target.checked } })} />
          </label>
        ))}
      </div>
    </section>
  );
}
