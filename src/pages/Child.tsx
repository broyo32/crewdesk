import { useMemo, useState } from 'react';
import { Navigate, useOutletContext, useParams } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useLive, useLiveDoc, useNow } from '../lib/hooks';
import { useLastLog, useMeds, pregnancyWeek, age, stageOf, trackedOf, TRACK_ALL, TRACK_NONE } from '../lib/kids';
import { expand, useEventsOf } from '../lib/events';
import { addDays, clock, elapsedShort, relativeDay, shortDay, timeOf, today, wallToDate, dateToWall } from '../lib/time';
import { DetailHeader, Icon, Ring, Sheet, useToast } from '../components/ui';
import { EventForm } from '../components/EventForm';
import type { BabyLog, Child, ChecklistItem, Group, Growth, LogType, Medication, Tracked } from '../lib/types';

export function ChildPage() {
  const group = useOutletContext<Group>();
  const { cid } = useParams();
  const { data: child, loading } = useLiveDoc<Child>(`groups/${group.id}/children/${cid}`);
  const [tab, setTab] = useState<'main' | 'health' | 'info'>('main');
  if (loading) return null;
  if (!child) return <Navigate to={`/g/${group.id}/hijos`} replace />;
  const pregnancy = child.status === 'pregnancy';

  return (
    <main className="screen">
      <DetailHeader title={`${pregnancy ? '🤰' : '👶'} ${child.name}`} back={`/g/${group.id}/hijos`} />
      <div className="seg">
        <button type="button" className={tab === 'main' ? 'on' : ''} onClick={() => setTab('main')}>{pregnancy ? 'Embarazo' : 'Día a día'}</button>
        <button type="button" className={tab === 'health' ? 'on' : ''} onClick={() => setTab('health')}>{pregnancy ? 'Citas' : 'Salud'}</button>
        <button type="button" className={tab === 'info' ? 'on' : ''} onClick={() => setTab('info')}>Ficha</button>
      </div>
      {tab === 'main' && (pregnancy ? <Pregnancy group={group} child={child} /> : <Daily group={group} child={child} />)}
      {tab === 'health' && <Health group={group} child={child} />}
      {tab === 'info' && <Info group={group} child={child} />}
    </main>
  );
}

// ---------- Pregnancy ----------

function Pregnancy({ group, child }: { group: Group; child: Child & { id: string } }) {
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
      <UpcomingFor group={group} child={child} emoji="🩺" label="Próximas citas" />

      <section className="stack">
        <h2>Cosas para el bebé {list.length > 0 && `· faltan ${left}`}</h2>
        <div className="list">
          {list.map((i) => (
            <div key={i.id} className="shop-item">
              <label>
                <input type="checkbox" className="round-check" checked={i.done} onChange={() => updateDoc(doc(db, 'groups', group.id, 'children', child.id, 'checklist', i.id), { done: !i.done })} />
                <span className="grow" style={{ textDecoration: i.done ? 'line-through' : undefined, color: i.done ? 'var(--ink-3)' : undefined }}>{i.text}</span>
              </label>
              <button type="button" className="icon-btn plain" aria-label={`Eliminar ${i.text}`} style={{ color: 'var(--ink-3)' }} onClick={() => deleteDoc(doc(db, 'groups', group.id, 'children', child.id, 'checklist', i.id))}><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
        <form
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
        </form>
      </section>

      <button type="button" className="btn" onClick={() => setBorn(true)}>🎉 ¡Ha nacido!</button>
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

function Daily({ group, child }: { group: Group; child: Child & { id: string } }) {
  const { user } = useAuth();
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
  const name = (uid: string) => (uid === user!.uid ? 'tú' : group.memberNames?.[uid] ?? '');
  const logsRef = collection(db, 'groups', group.id, 'children', child.id, 'logs');

  async function log(data: Partial<BabyLog>, at: Date) {
    const ref = await addDoc(logsRef, { ...data, start: Timestamp.fromDate(at), end: null, by: user!.uid });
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
          <span className="faint ellipsis">{feed ? `${feedText(feed)} · ${name(feed.by)}` : 'sin registrar'}</span>
          <button type="button" className="btn small" onClick={() => setSheet('feed')}>+ Toma</button>
        </div>
        )}
        {tr.diaper && (
        <div className="stat">
          <span className="faint">🧷 Pañal</span>
          <span className="big">{diaper ? elapsedShort(diaper.start.toDate(), now) : '—'}</span>
          <span className="faint ellipsis">{diaper ? `${diaperText(diaper)} · ${name(diaper.by)}` : 'sin registrar'}</span>
          <button type="button" className="btn small" onClick={() => setSheet('diaper')}>+ Pañal</button>
        </div>
        )}
        {tr.sleep && (
        <div className={`stat ${sleeping ? 'live' : ''}`}>
          <span className="faint">🌙 Sueño</span>
          <span className="big">{sleeping ? elapsedShort(sleep!.start.toDate(), now) : sleep?.end ? elapsedShort(sleep.end.toDate(), now) : '—'}</span>
          <span className="faint ellipsis">{sleeping ? 'durmiendo' : sleep?.end ? 'despierto' : 'sin registrar'}</span>
          <button type="button" className={`btn small ${sleeping ? 'secondary' : ''}`} onClick={toggleSleep}>{sleeping ? 'Despertó' : 'Se durmió'}</button>
        </div>
        )}
      </div>
      )}

      {(stageOf(child) === 'kid' || count === 0) && (
        <UpcomingFor group={group} child={child} emoji="📌" label="Hoy y mañana" days={1} empty="Nada para hoy ni mañana." />
      )}

      <MedsDue group={group} child={child} />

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
                  <span className="faint">{relativeDay(dateToWall(l.start.toDate()).slice(0, 10), now)} · {name(l.by)}</span>
                </span>
                <span className="right">
                  <span className="time">{clock(l.start.toDate())}</span>
                  {l.type === 'sleep' && !l.end && <span className="pill cyan">En curso</span>}
                </span>
                <button type="button" className="icon-btn plain" style={{ color: 'var(--ink-3)', width: 36 }} aria-label="Eliminar registro" onClick={() => deleteDoc(doc(logsRef, l.id))}><Icon name="trash" size={18} /></button>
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

function MedsDue({ group, child }: { group: Group; child: Child & { id: string } }) {
  const { data: meds } = useMeds(group.id, child.id);
  const now = useNow();
  if (!meds.length) return null;
  return (
    <section className="stack">
      <h2>Medicación</h2>
      <div className="list">{meds.map((m) => <MedRow key={m.id} group={group} child={child} med={m} now={now} />)}</div>
    </section>
  );
}

function MedRow({ group, child, med, now }: { group: Group; child: Child & { id: string }; med: Medication & { id: string }; now: Date }) {
  const { user } = useAuth();
  const toast = useToast();
  const next = med.nextDoseAt?.toDate();
  const late = next && next.getTime() < now.getTime();
  async function given() {
    const at = new Date();
    const nextAt = new Date(at.getTime() + med.everyHours * 3600000);
    const ended = med.until && dateToWall(nextAt).slice(0, 10) > med.until;
    await updateDoc(doc(db, 'groups', group.id, 'children', child.id, 'meds', med.id), {
      lastGivenAt: Timestamp.fromDate(at),
      lastGivenBy: user!.uid,
      nextDoseAt: ended ? null : Timestamp.fromDate(nextAt),
      active: !ended,
    });
    toast({ text: `${med.name}: dosis apuntada` });
  }
  return (
    <div className="item">
      <span className="emoji-badge">💊</span>
      <span className="grow">
        <b>{med.name}</b>{med.dose ? ` · ${med.dose}` : ''}
        <span className="faint" style={{ display: 'block' }}>
          Cada {med.everyHours} h{med.lastGivenAt ? ` · última ${clock(med.lastGivenAt.toDate())} (${group.memberNames?.[med.lastGivenBy ?? ''] ?? ''})` : ''}
        </span>
        {next && <span className="small" style={{ color: late ? 'var(--danger)' : 'var(--sage)', fontWeight: 600 }}>{late ? 'Toca ya' : `Próxima: ${relativeDay(dateToWall(next).slice(0, 10), now)} ${clock(next)}`}</span>}
      </span>
      <button type="button" className="btn small" onClick={given}>Dada</button>
    </div>
  );
}

function Health({ group, child }: { group: Group; child: Child & { id: string } }) {
  const [addMed, setAddMed] = useState(false);
  const [addGrowth, setAddGrowth] = useState(false);
  const q = useMemo(() => query(collection(db, 'groups', group.id, 'children', child.id, 'growth'), orderBy('date', 'desc')), [group.id, child.id]);
  const { data: growth } = useLive<Growth>(q, [q]);
  const pregnancy = child.status === 'pregnancy';

  return (
    <>
      <UpcomingFor group={group} child={child} emoji={pregnancy ? '🩺' : '💉'} label={pregnancy ? 'Citas y ecografías' : 'Citas, revisiones y vacunas'} />
      {!pregnancy && (
        <>
          <MedsDue group={group} child={child} />
          <button type="button" className="btn secondary" onClick={() => setAddMed(true)}><Icon name="plus" size={18} /> Añadir medicación</button>
          <section className="stack">
            <div className="row between">
              <h2>Peso y altura</h2>
              <button type="button" className="btn small secondary" onClick={() => setAddGrowth(true)}>Añadir</button>
            </div>
            {growth.length === 0 ? <p className="empty tile">Sin medidas todavía</p> : <GrowthList list={growth} group={group} child={child} />}
          </section>
        </>
      )}
      {addMed && <MedSheet group={group} child={child} onClose={() => setAddMed(false)} />}
      {addGrowth && <GrowthSheet group={group} child={child} onClose={() => setAddGrowth(false)} />}
    </>
  );
}

function UpcomingFor({ group, child, emoji, label, days = 365, empty = 'Nada programado. Las citas aparecen también en el calendario.' }: { group: Group; child: Child & { id: string }; emoji: string; label: string; days?: number; empty?: string }) {
  const { user } = useAuth();
  const { events } = useEventsOf([group.id]);
  const [adding, setAdding] = useState(false);
  const t = today();
  const list = expand(events.filter((e) => e.childId === child.id), t, addDays(t, days)).slice(0, 6);
  return (
    <section className="stack">
      <div className="row between">
        <h2>{label}</h2>
        <button type="button" className="btn small secondary" onClick={() => setAdding(true)}>Añadir</button>
      </div>
      {list.length === 0 ? (
        <p className="empty tile">{empty}</p>
      ) : (
        <div className="list">
          {list.map((o) => (
            <div key={o.event.id + o.start} className="item">
              <span className="emoji-badge">{o.event.emoji || emoji}</span>
              <span className="grow"><b>{o.event.title}</b><span className="faint" style={{ display: 'block' }}>{relativeDay(o.day)}{o.event.allDay ? '' : ` · ${timeOf(o.start)}`}{o.event.location ? ` · ${o.event.location}` : ''}</span></span>
            </div>
          ))}
        </div>
      )}
      {adding && <EventForm groups={[group]} uid={user!.uid} groupId={group.id} day={t} childId={child.id} onClose={() => setAdding(false)} />}
    </section>
  );
}

function MedSheet({ group, child, onClose }: { group: Group; child: Child & { id: string }; onClose: () => void }) {
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [every, setEvery] = useState(8);
  const [first, setFirst] = useState(dateToWall(new Date(Date.now() + 15 * 60000)));
  const [days, setDays] = useState('');
  async function save() {
    if (!name.trim()) return;
    const start = wallToDate(first);
    let next = start;
    while (next.getTime() < Date.now()) next = new Date(next.getTime() + every * 3600000);
    await addDoc(collection(db, 'groups', group.id, 'children', child.id, 'meds'), {
      name: name.trim(),
      dose: dose.trim(),
      everyHours: every,
      startAt: Timestamp.fromDate(start),
      until: days ? addDays(first.slice(0, 10), Number(days) - 1) : null,
      active: true,
      lastGivenAt: null,
      lastGivenBy: null,
      nextDoseAt: Timestamp.fromDate(next),
      createdAt: serverTimestamp(),
    });
    onClose();
  }
  return (
    <Sheet title="Medicación" onClose={onClose}>
      <label className="field">Medicamento<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Vitamina D" autoFocus /></label>
      <label className="field">Dosis (opcional)<input className="input" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Ej. 2 gotas" /></label>
      <label className="field">Cada cuántas horas
        <select className="input" value={every} onChange={(e) => setEvery(Number(e.target.value))}>
          {[4, 6, 8, 12, 24, 48].map((h) => <option key={h} value={h}>Cada {h} h</option>)}
        </select>
      </label>
      <label className="field">Primera dosis<input type="datetime-local" className="input" value={first} onChange={(e) => setFirst(e.target.value)} /></label>
      <label className="field">Durante cuántos días (vacío = sin fin)<input type="number" inputMode="numeric" className="input" value={days} onChange={(e) => setDays(e.target.value)} min={1} /></label>
      <p className="faint">Os llegará un aviso a los dos cuando toque. Al pulsar «Dada», la siguiente se cuenta desde ese momento.</p>
      <button type="button" className="btn block" onClick={save} disabled={!name.trim()}>Guardar</button>
    </Sheet>
  );
}

function GrowthSheet({ group, child, onClose }: { group: Group; child: Child & { id: string }; onClose: () => void }) {
  const [date, setDate] = useState(today());
  const [kg, setKg] = useState('');
  const [cm, setCm] = useState('');
  async function save() {
    await addDoc(collection(db, 'groups', group.id, 'children', child.id, 'growth'), {
      date,
      weightKg: kg ? Number(kg.replace(',', '.')) : null,
      heightCm: cm ? Number(cm.replace(',', '.')) : null,
    });
    onClose();
  }
  return (
    <Sheet title="Nueva medida" onClose={onClose}>
      <label className="field">Fecha<input type="date" className="input" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label>
      <div className="row">
        <label className="field grow">Peso (kg)<input inputMode="decimal" className="input" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="6,4" /></label>
        <label className="field grow">Altura (cm)<input inputMode="decimal" className="input" value={cm} onChange={(e) => setCm(e.target.value)} placeholder="63" /></label>
      </div>
      <button type="button" className="btn block" disabled={!kg && !cm} onClick={save}>Guardar</button>
    </Sheet>
  );
}

function GrowthList({ list, group, child }: { list: Growth[]; group: Group; child: Child & { id: string } }) {
  const weights = [...list].reverse().filter((g) => g.weightKg);
  const max = Math.max(...weights.map((g) => g.weightKg!), 1);
  const min = Math.min(...weights.map((g) => g.weightKg!), 0);
  const pts = weights.map((g, i) => `${weights.length === 1 ? 50 : (i / (weights.length - 1)) * 100},${40 - ((g.weightKg! - min) / (max - min || 1)) * 36 - 2}`).join(' ');
  return (
    <>
      {weights.length > 1 && (
        <div className="tile">
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" style={{ width: '100%', height: 80 }} role="img" aria-label="Evolución del peso">
            <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      )}
      <div className="list">
        {list.map((g) => (
          <div key={g.id} className="item">
            <span className="grow"><b>{g.weightKg ? `${String(g.weightKg).replace('.', ',')} kg` : ''}{g.weightKg && g.heightCm ? ' · ' : ''}{g.heightCm ? `${String(g.heightCm).replace('.', ',')} cm` : ''}</b><span className="faint" style={{ display: 'block' }}>{shortDay(g.date)}</span></span>
            <button type="button" className="icon-btn plain" style={{ color: 'var(--ink-3)' }} aria-label="Eliminar medida" onClick={() => deleteDoc(doc(db, 'groups', group.id, 'children', child.id, 'growth', g.id))}><Icon name="trash" size={18} /></button>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- Info ----------

function Info({ group, child }: { group: Group; child: Child & { id: string } }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: child.name,
    dueDate: child.dueDate ?? '',
    birthDate: child.birthDate ?? '',
    allergies: child.allergies ?? '',
    bloodType: child.bloodType ?? '',
    pediatrician: child.pediatrician ?? '',
    school: child.school ?? '',
    clothesSize: child.clothesSize ?? '',
    shoeSize: child.shoeSize ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const pregnancy = child.status === 'pregnancy';
  async function save() {
    await updateDoc(doc(db, 'groups', group.id, 'children', child.id), { ...f, name: f.name.trim() || child.name, dueDate: f.dueDate || null, birthDate: f.birthDate || null });
    toast({ text: 'Ficha guardada' });
  }
  async function remove() {
    if (!confirm(`¿Eliminar la ficha de ${child.name}? Se perderán sus registros.`)) return;
    await deleteDoc(doc(db, 'groups', group.id, 'children', child.id));
  }
  return (
    <>
      {!pregnancy && child.birthDate && <p className="muted">{age(child.birthDate)}</p>}
      {!pregnancy && <Tracking group={group} child={child} />}
      <label className="field">Nombre<input className="input" value={f.name} onChange={set('name')} /></label>
      {pregnancy ? (
        <label className="field">Fecha prevista de parto<input type="date" className="input" value={f.dueDate} onChange={set('dueDate')} /></label>
      ) : (
        <label className="field">Fecha de nacimiento<input type="date" className="input" value={f.birthDate} onChange={set('birthDate')} /></label>
      )}
      <label className="field">Alergias<input className="input" value={f.allergies} onChange={set('allergies')} placeholder="Ninguna conocida" /></label>
      <label className="field">Grupo sanguíneo<input className="input" value={f.bloodType} onChange={set('bloodType')} placeholder="Ej. A+" /></label>
      <label className="field">{pregnancy ? 'Matrona / ginecóloga' : 'Pediatra'}<input className="input" value={f.pediatrician} onChange={set('pediatrician')} placeholder="Nombre y teléfono" /></label>
      {!pregnancy && (
        <>
          <label className="field">Colegio o guardería<input className="input" value={f.school} onChange={set('school')} placeholder="Nombre y teléfono" /></label>
          <div className="row">
            <label className="field grow">Talla de ropa<input className="input" value={f.clothesSize} onChange={set('clothesSize')} /></label>
            <label className="field grow">Pie<input className="input" value={f.shoeSize} onChange={set('shoeSize')} /></label>
          </div>
        </>
      )}
      <button type="button" className="btn" onClick={save}>Guardar ficha</button>
      <button type="button" className="btn danger" onClick={remove}>Eliminar ficha</button>
    </>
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
