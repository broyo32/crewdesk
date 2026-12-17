// Health pieces shared by children and pets: medication with a schedule,
// weight (and height) log, and calendar events linked to them.
// `base` is the Firestore path of the child or pet, e.g. "groups/g1/pets/p1".
import { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useGroups, useNow } from '../lib/hooks';
import { useMedsAt } from '../lib/kids';
import { expand, useEventsOf, type Occurrence } from '../lib/events';
import { addDays, clock, relativeDay, shortDay, timeOf, today, wallToDate, dateToWall } from '../lib/time';
import { Icon, Sheet, useToast } from './ui';
import { EventForm } from './EventForm';
import { EventDetail, type Scope } from './CalendarView';
import type { CalEvent, Group, Growth, Medication } from '../lib/types';

export function MedsDue({ group, base, readOnly = false }: { group: Group; base: string; readOnly?: boolean }) {
  const { data: meds } = useMedsAt(base);
  const now = useNow();
  if (!meds.length) return null;
  return (
    <section className="stack">
      <h2>Medicación</h2>
      <div className="list">{meds.map((m) => <MedRow key={m.id} group={group} base={base} med={m} now={now} readOnly={readOnly} />)}</div>
    </section>
  );
}

function MedRow({ group, base, med, now, readOnly }: { group: Group; base: string; med: Medication & { id: string }; now: Date; readOnly: boolean }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const next = med.nextDoseAt?.toDate();
  const late = next && next.getTime() < now.getTime();
  async function given() {
    const at = new Date();
    const nextAt = new Date(at.getTime() + med.everyHours * 3600000);
    const ended = med.until && dateToWall(nextAt).slice(0, 10) > med.until;
    await updateDoc(doc(db, base, 'meds', med.id), {
      lastGivenAt: Timestamp.fromDate(at),
      lastGivenBy: user!.uid,
      lastGivenByName: profile?.name ?? '',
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
          Cada {med.everyHours} h{med.lastGivenAt ? ` · última ${clock(med.lastGivenAt.toDate())} (${med.lastGivenBy === user!.uid ? 'tú' : group.memberNames?.[med.lastGivenBy ?? ''] ?? med.lastGivenByName ?? ''})` : ''}
        </span>
        {next && <span className="small" style={{ color: late ? 'var(--danger)' : 'var(--sage)', fontWeight: 600 }}>{late ? 'Toca ya' : `Próxima: ${relativeDay(dateToWall(next).slice(0, 10), now)} ${clock(next)}`}</span>}
      </span>
      {!readOnly && <button type="button" className="btn small" onClick={given}>Dada</button>}
    </div>
  );
}

export function MedSheet({ base, onClose }: { base: string; onClose: () => void }) {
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
    await addDoc(collection(db, base, 'meds'), {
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

export function GrowthSheet({ base, onClose, height = true }: { base: string; onClose: () => void; height?: boolean }) {
  const [date, setDate] = useState(today());
  const [kg, setKg] = useState('');
  const [cm, setCm] = useState('');
  async function save() {
    await addDoc(collection(db, base, 'growth'), {
      date,
      weightKg: kg ? Number(kg.replace(',', '.')) : null,
      heightCm: cm ? Number(cm.replace(',', '.')) : null,
    });
    onClose();
  }
  return (
    <Sheet title={height ? 'Nueva medida' : 'Nuevo peso'} onClose={onClose}>
      <label className="field">Fecha<input type="date" className="input" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label>
      <div className="row">
        <label className="field grow">Peso (kg)<input inputMode="decimal" className="input" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="6,4" /></label>
        {height && <label className="field grow">Altura (cm)<input inputMode="decimal" className="input" value={cm} onChange={(e) => setCm(e.target.value)} placeholder="63" /></label>}
      </div>
      <button type="button" className="btn block" disabled={!kg && !cm} onClick={save}>Guardar</button>
    </Sheet>
  );
}

export function GrowthList({ list, base, readOnly = false }: { list: Growth[]; base: string; readOnly?: boolean }) {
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
            {!readOnly && <button type="button" className="icon-btn plain" style={{ color: 'var(--ink-3)' }} aria-label="Eliminar medida" onClick={() => deleteDoc(doc(db, base, 'growth', g.id))}><Icon name="trash" size={18} /></button>}
          </div>
        ))}
      </div>
    </>
  );
}

export type EventLink = { childId: string } | { petId: string };

/**
 * Upcoming calendar events linked to a child or a pet, with an "Añadir" button.
 * Events come from every CrewDesk of mine (a shared child can have family
 * events in one and private ones in another); `visibleIn` are the CrewDesks
 * where the profile can be seen, offered when adding one.
 */
export function UpcomingFor({ visibleIn, defaultGid, link, emoji, label, days = 365, empty = 'Nada programado. Las citas aparecen también en el calendario.' }: { visibleIn: string[]; defaultGid: string; link: EventLink; emoji: string; label: string; days?: number; empty?: string }) {
  const { user } = useAuth();
  const { groups } = useGroups();
  const ids = useMemo(() => groups.map((g) => g.id), [groups]);
  const { events } = useEventsOf(ids);
  const choices = groups.filter((g) => visibleIn.includes(g.id));
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Occurrence | null>(null);
  const [editing, setEditing] = useState<{ event: CalEvent; start: string; scope: Scope } | null>(null);
  const t = today();
  const list = expand(events.filter((e) => ('childId' in link ? e.childId === link.childId : e.petId === link.petId)), t, addDays(t, days)).slice(0, 6);
  const groupOf = (gid: string) => groups.find((g) => g.id === gid);
  return (
    <section className="stack">
      <div className="row between">
        <h2>{label}</h2>
        {choices.length > 0 && <button type="button" className="btn small secondary" onClick={() => setAdding(true)}>Añadir</button>}
      </div>
      {list.length === 0 ? (
        <p className="empty tile">{empty}</p>
      ) : (
        <div className="list">
          {list.map((o) => (
            <button key={o.event.id + o.start} type="button" className="item" style={{ width: '100%', border: 0, font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpen(o)}>
              <span className="emoji-badge">{o.event.emoji || emoji}</span>
              <span className="grow"><b>{o.event.title}</b><span className="faint" style={{ display: 'block' }}>{relativeDay(o.day)}{o.event.allDay ? '' : ` · ${timeOf(o.start)}`}{o.event.location ? ` · ${o.event.location}` : ''}{choices.length > 1 && groupOf(o.event.groupId) ? ` · ${groupOf(o.event.groupId)!.emoji} ${groupOf(o.event.groupId)!.name}` : ''}</span></span>
              <Icon name="chevron" size={18} />
            </button>
          ))}
        </div>
      )}
      {choices.length > 1 && <p className="faint">Cada evento lo ven los miembros del CrewDesk donde se crea.</p>}
      {open && (
        <EventDetail
          occ={open}
          group={groupOf(open.event.groupId)}
          onClose={() => setOpen(null)}
          onEdit={(scope) => {
            setEditing({ event: open.event, start: open.start, scope });
            setOpen(null);
          }}
        />
      )}
      {editing && <EventForm groups={groups} uid={user!.uid} day={editing.start.slice(0, 10)} editing={editing} onClose={() => setEditing(null)} />}
      {adding && <EventForm groups={choices} uid={user!.uid} groupId={choices.some((g) => g.id === defaultGid) ? defaultGid : choices[0]?.id} day={t} {...link} onClose={() => setAdding(false)} />}
    </section>
  );
}
