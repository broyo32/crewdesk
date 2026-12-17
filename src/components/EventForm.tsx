import { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { describe, truncateBefore, type Freq, type Recurrence } from '../lib/recurrence';
import { REMIND_OPTIONS } from '../lib/events';
import { timeOf, WEEKDAYS_SHORT, weekday } from '../lib/time';
import { useProfiles } from '../lib/shared';
import { EmojiPicker, Icon, Sheet, useToast } from './ui';
import type { CalEvent, Child, Group, Pet } from '../lib/types';

type Scope = 'this' | 'following' | 'all';

/** "10:30" → "11:30" (capped at 23:59). */
function plusOneHour(t: string): string {
  const [h, m] = (t || '10:00').split(':').map(Number);
  return h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const EMOJI_HINTS: [RegExp, string][] = [
  [/cumple/i, '🎂'], [/aniversario/i, '💞'], [/cena|comida|restaurante/i, '🍽️'], [/caf[eé]/i, '☕'],
  [/pediatra|m[eé]dic|revisi[oó]n|consulta/i, '🩺'], [/vacuna/i, '💉'], [/eco(graf)?/i, '🤰'], [/dentista/i, '🦷'],
  [/pastilla|medicina|vitamina/i, '💊'], [/viaje|vuelo|avi[oó]n/i, '✈️'], [/playa/i, '🏖️'], [/compra|s[uú]per/i, '🛒'],
  [/fiesta/i, '🎉'], [/peli|cine/i, '🎬'], [/gimnasio|gym|correr/i, '🏃'], [/regar|planta/i, '🪴'], [/veterinari/i, '🐾'],
  [/basura/i, '🗑️'], [/pago|alquiler|factura/i, '💶'], [/cole|colegio|guarder/i, '🎒'], [/t[eé]cnico|averi|fontaner/i, '🔧'],
];

export function suggestEmoji(title: string): string {
  return EMOJI_HINTS.find(([re]) => re.test(title))?.[1] ?? '';
}

interface Props {
  groups: Group[];
  uid: string;
  /** Group preselected for a new event. */
  groupId?: string;
  /** Day preselected for a new event. */
  day: string;
  /** When editing: the event and the occurrence that was tapped. */
  editing?: { event: CalEvent; start: string; scope: Scope } | null;
  childId?: string;
  petId?: string;
  onClose: () => void;
}

type RepeatChoice = 'none' | Freq | 'custom';

export function EventForm({ groups, uid, groupId, day, editing, childId, petId, onClose }: Props) {
  const toast = useToast();
  const ev = editing?.event;
  const occDay = editing?.start.slice(0, 10);
  const [gid, setGid] = useState(ev?.groupId ?? groupId ?? groups[0]?.id);
  const group = groups.find((g) => g.id === gid);
  const [title, setTitle] = useState(ev?.title ?? '');
  const [emoji, setEmoji] = useState(ev?.emoji ?? '');
  const [emojiTouched, setEmojiTouched] = useState(!!ev?.emoji);
  const [allDay, setAllDay] = useState(ev?.allDay ?? false);
  const [date, setDate] = useState(editing?.scope === 'all' ? ev!.start.slice(0, 10) : occDay ?? day);
  const [time, setTime] = useState(ev ? timeOf(ev.start) : '10:00');
  const [endTime, setEndTime] = useState(ev?.endTime ?? '');
  const rec = ev?.recurrence ?? null;
  const [repeat, setRepeat] = useState<RepeatChoice>(!rec ? 'none' : rec.interval > 1 ? 'custom' : rec.freq);
  const [interval, setInterval] = useState(rec?.interval ?? 2);
  const [unit, setUnit] = useState<Freq>(rec?.freq ?? 'daily');
  const [weekdays, setWeekdays] = useState<number[]>(rec?.byWeekday ?? []);
  const [ends, setEnds] = useState<'never' | 'until' | 'count'>(rec?.until ? 'until' : rec?.count ? 'count' : 'never');
  const [until, setUntil] = useState(rec?.until ?? '');
  const [count, setCount] = useState(rec?.count ?? 10);
  const [remind, setRemind] = useState<number | null>(ev ? ev.remindMinutes : 30);
  const [forUid, setForUid] = useState<string>(ev?.forUids?.[0] ?? '');
  const [location, setLocation] = useState(ev?.location ?? '');
  const [note, setNote] = useState(ev?.note ?? '');
  // Who the event is about: "c:<childId>", "p:<petId>" or "".
  const initialLink = ev?.childId ? `c:${ev.childId}` : ev?.petId ? `p:${ev.petId}` : childId ? `c:${childId}` : petId ? `p:${petId}` : '';
  const [link, setLink] = useState(initialLink);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  // Own and shared children/pets of the chosen CrewDesk.
  const { data: kids } = useProfiles<Child>(group, 'children', !!group?.modules.includes('kids'));
  const { data: pets } = useProfiles<Pet>(group, 'pets', !!group?.modules.includes('pets'));

  const freq: Freq | null = repeat === 'none' ? null : repeat === 'custom' ? unit : repeat;
  const recurrence: Recurrence | null = useMemo(() => {
    if (!freq) return null;
    return {
      freq,
      interval: repeat === 'custom' ? Math.max(1, Number(interval) || 1) : 1,
      byWeekday: freq === 'weekly' ? (weekdays.length ? weekdays : [weekday(date)]) : [],
      until: ends === 'until' && until ? until : null,
      count: ends === 'count' ? Math.max(1, Number(count) || 1) : null,
    };
  }, [freq, repeat, interval, weekdays, ends, until, count, date]);

  const start = `${date}T${allDay ? '00:00' : time || '10:00'}`;

  function onTitle(v: string) {
    setTitle(v);
    if (!emojiTouched) setEmoji(suggestEmoji(v));
  }

  async function save() {
    if (!title.trim() || !gid) return;
    setBusy(true);
    const data = {
      title: title.trim(),
      emoji,
      allDay,
      start,
      endTime: allDay || !endTime ? null : endTime,
      location: location.trim(),
      note: note.trim(),
      recurrence,
      remindMinutes: remind,
      forUids: forUid ? [forUid] : [],
      childId: link.startsWith('c:') ? link.slice(2) : null,
      petId: link.startsWith('p:') ? link.slice(2) : null,
    };
    try {
      if (!ev) {
        await addDoc(collection(db, 'groups', gid, 'events'), { ...data, exdates: [], createdBy: uid, createdAt: serverTimestamp() });
      } else {
        const ref = doc(db, 'groups', ev.groupId, 'events', ev.id);
        const scope = ev.recurrence ? editing!.scope : 'all';
        if (scope === 'all') {
          await updateDoc(ref, data);
        } else if (scope === 'this') {
          await updateDoc(ref, { exdates: [...(ev.exdates ?? []), occDay] });
          await addDoc(collection(db, 'groups', ev.groupId, 'events'), { ...data, recurrence: null, exdates: [], createdBy: uid, createdAt: serverTimestamp() });
        } else {
          const cut = truncateBefore(ev.start, ev.recurrence!, occDay!);
          if (cut) await updateDoc(ref, { recurrence: cut });
          else await deleteDoc(ref);
          await addDoc(collection(db, 'groups', ev.groupId, 'events'), { ...data, exdates: [], createdBy: uid, createdAt: serverTimestamp() });
        }
      }
      toast({ text: ev ? 'Evento actualizado' : 'Evento creado' });
      onClose();
    } catch (e) {
      console.error(e);
      toast({ text: 'No se ha podido guardar' });
      setBusy(false);
    }
  }

  const scopeText = ev?.recurrence ? { this: 'Solo este día', following: 'Este y los siguientes', all: 'Toda la serie' }[editing!.scope] : null;

  return (
    <Sheet title={ev ? 'Editar evento' : 'Nuevo evento'} onClose={onClose}>
      {scopeText && <p className="tag" style={{ background: 'var(--gold-soft)', alignSelf: 'flex-start' }}>Cambiando: {scopeText}</p>}
      <div className="row">
        <button type="button" className="emoji-badge" style={{ width: 52, height: 52, fontSize: 26, cursor: 'pointer', border: '1px dashed var(--line)' }} aria-label="Elegir emoticono" onClick={() => setPicking(true)}>
          {emoji || '🙂'}
        </button>
        <input className="input grow" value={title} onChange={(e) => onTitle(e.target.value)} placeholder="Título" aria-label="Título" maxLength={80} autoFocus={!ev} />
      </div>

      {!ev && groups.length > 1 && (
        <label className="field">
          CrewDesk
          <select className="input" value={gid} onChange={(e) => setGid(e.target.value)}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
          </select>
        </label>
      )}

      <div className="list">
        <label className="item" style={{ cursor: 'pointer' }}>
          <span className="grow">Todo el día</span>
          <input type="checkbox" className="switch" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
        </label>
        <div className="item">
          <span className="grow">Fecha</span>
          <input type="date" className="input" style={{ width: 'auto' }} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Fecha" />
        </div>
        {!allDay && (
          <>
            <div className="item">
              <span className="grow">Empieza</span>
              <input type="time" className="input" style={{ width: 'auto' }} value={time} onChange={(e) => setTime(e.target.value)} aria-label="Hora de inicio" />
            </div>
            <div className="item">
              <span className="grow">Termina <span className="faint">(opcional)</span></span>
              {endTime ? (
                <>
                  <input type="time" className="input" style={{ width: 'auto' }} value={endTime} onChange={(e) => setEndTime(e.target.value)} aria-label="Hora de fin (opcional)" />
                  {/* iOS's "Restablecer" can't empty a time field, so removing it has its own button. */}
                  <button type="button" className="icon-btn plain" style={{ width: 36, color: 'var(--ink-3)' }} aria-label="Quitar hora de fin" onClick={() => setEndTime('')}>
                    <Icon name="close" size={18} />
                  </button>
                </>
              ) : (
                <button type="button" className="btn small secondary" onClick={() => setEndTime(plusOneHour(time))}>Añadir</button>
              )}
            </div>
          </>
        )}
      </div>

      {(!ev || editing?.scope !== 'this') && (
        <div className="stack">
          <h2>Repetición</h2>
          <select className="input" value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatChoice)} aria-label="Repetición">
            <option value="none">No se repite</option>
            <option value="daily">Cada día</option>
            <option value="weekly">Cada semana</option>
            <option value="monthly">Cada mes</option>
            <option value="yearly">Cada año</option>
            <option value="custom">Personalizado…</option>
          </select>
          {repeat === 'custom' && (
            <div className="row">
              <span>Cada</span>
              <input type="number" min={1} max={365} className="input" style={{ width: 80 }} value={interval} onChange={(e) => setInterval(Number(e.target.value))} aria-label="Intervalo" />
              <select className="input grow" value={unit} onChange={(e) => setUnit(e.target.value as Freq)} aria-label="Unidad">
                <option value="daily">días</option>
                <option value="weekly">semanas</option>
                <option value="monthly">meses</option>
                <option value="yearly">años</option>
              </select>
            </div>
          )}
          {freq === 'weekly' && (
            <div className="weekday-picker" role="group" aria-label="Días de la semana">
              {WEEKDAYS_SHORT.map((w, i) => {
                const on = weekdays.length ? weekdays.includes(i) : i === weekday(date);
                return (
                  <button
                    key={w}
                    type="button"
                    className={on ? 'on' : ''}
                    aria-pressed={on}
                    onClick={() => {
                      const base = weekdays.length ? weekdays : [weekday(date)];
                      const next = base.includes(i) ? base.filter((d) => d !== i) : [...base, i];
                      setWeekdays(next.length ? next : base);
                    }}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          )}
          {freq && (
            <>
              <div className="seg">
                <button type="button" className={ends === 'never' ? 'on' : ''} onClick={() => setEnds('never')}>Siempre</button>
                <button type="button" className={ends === 'until' ? 'on' : ''} onClick={() => setEnds('until')}>Hasta</button>
                <button type="button" className={ends === 'count' ? 'on' : ''} onClick={() => setEnds('count')}>Nº veces</button>
              </div>
              {ends === 'until' && <input type="date" className="input" value={until} min={date} onChange={(e) => setUntil(e.target.value)} aria-label="Último día" />}
              {ends === 'count' && <input type="number" className="input" min={1} value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Número de veces" />}
              <p className="faint">{describe(recurrence, start)}</p>
            </>
          )}
        </div>
      )}

      <label className="field">
        Aviso
        <select className="input" value={remind ?? ''} onChange={(e) => setRemind(e.target.value === '' ? null : Number(e.target.value))}>
          {REMIND_OPTIONS.map((o) => <option key={String(o.value)} value={o.value ?? ''}>{o.label}{allDay && o.value !== null && o.value < 1440 ? ' (desde las 9:00)' : ''}</option>)}
        </select>
      </label>

      {group && group.memberIds.length > 1 && (
        <label className="field">
          Para
          <select className="input" value={forUid} onChange={(e) => setForUid(e.target.value)}>
            <option value="">Todos</option>
            {group.memberIds.map((m) => <option key={m} value={m}>{group.memberNames?.[m] ?? 'Miembro'}</option>)}
          </select>
        </label>
      )}

      {kids.length + pets.length > 0 && (
        <label className="field">
          Relacionado con
          <select className="input" value={link} onChange={(e) => setLink(e.target.value)}>
            <option value="">Nadie en concreto</option>
            {kids.map((k) => <option key={k.id} value={`c:${k.id}`}>{k.name}</option>)}
            {pets.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.emoji} {p.name}</option>)}
          </select>
        </label>
      )}

      <label className="field">
        Lugar
        <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} />
      </label>
      <label className="field">
        Nota
        <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      </label>

      <button type="button" className="btn block" disabled={busy || !title.trim()} onClick={save}>Guardar</button>
      {picking && (
        <EmojiPicker
          value={emoji}
          onChange={(e) => {
            setEmoji(e);
            setEmojiTouched(true);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </Sheet>
  );
}

export async function deleteOccurrence(ev: CalEvent, occStart: string, scope: Scope): Promise<void> {
  const ref = doc(db, 'groups', ev.groupId, 'events', ev.id);
  const day = occStart.slice(0, 10);
  if (!ev.recurrence || scope === 'all') return deleteDoc(ref);
  if (scope === 'this') return updateDoc(ref, { exdates: [...(ev.exdates ?? []), day] });
  const cut = truncateBefore(ev.start, ev.recurrence, day);
  return cut ? updateDoc(ref, { recurrence: cut }) : deleteDoc(ref);
}
