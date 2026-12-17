// Pet care tasks: a row with "Hecho" and the sheet to add or edit one.
import { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/hooks';
import { careStatus, dueDay, scheduleText, type CareSchedule } from '../lib/cares';
import { CARE_IDEAS } from '../lib/pets';
import { diffDays, relativeDay, today, WEEKDAYS_SHORT, weekday } from '../lib/time';
import { EmojiPicker, Sheet, useToast } from './ui';
import type { Care, Group, Pet } from '../lib/types';

const STATUS_ORDER = { late: 0, today: 1, ok: 2 } as const;

/** Late first, then due today, then the rest by next due day. */
export function sortCares<T extends Care>(cares: T[], day = today()): T[] {
  return [...cares].sort((a, b) => {
    const sa = STATUS_ORDER[careStatus(a, day)];
    const sb = STATUS_ORDER[careStatus(b, day)];
    return sa - sb || dueDay(a).localeCompare(dueDay(b)) || a.title.localeCompare(b.title);
  });
}

function doneText(care: Care, group: Group, uid: string, day: string): string {
  if (!care.lastDoneDay) return 'Sin hacer todavía';
  const ago = diffDays(day, care.lastDoneDay);
  const when = ago === 0 ? 'hoy' : ago === 1 ? 'ayer' : `hace ${ago} días`;
  const who = care.lastDoneBy === uid ? 'tú' : group.memberNames?.[care.lastDoneBy ?? ''] ?? care.lastDoneByName ?? '';
  return `Hecho ${when}${who ? ` · ${who}` : ''}`;
}

export function CareRow({ group, care, pet, showPet = true, onEdit, readOnly = false }: { group: Group; care: Care; pet?: Pet; showPet?: boolean; onEdit?: () => void; readOnly?: boolean }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const day = today();
  const status = careStatus(care, day);
  const due = dueDay(care);
  const ref = doc(db, 'groups', group.id, 'cares', care.id);

  async function done() {
    const prev = { lastDoneDay: care.lastDoneDay ?? null, lastDoneAt: care.lastDoneAt ?? null, lastDoneBy: care.lastDoneBy ?? null, lastDoneByName: care.lastDoneByName ?? null, lateNotifiedFor: care.lateNotifiedFor ?? null };
    await updateDoc(ref, { lastDoneDay: day, lastDoneAt: Timestamp.now(), lastDoneBy: user!.uid, lastDoneByName: profile?.name ?? '', lateNotifiedFor: null });
    toast({ text: `${care.title}: hecho`, action: { label: 'Deshacer', run: () => updateDoc(ref, prev) } });
  }

  const pill =
    status === 'late' ? <span className="pill red">Atrasado</span>
    : status === 'today' ? <span className="pill amber">Toca hoy</span>
    : <span className="pill green">{relativeDay(due)}</span>;

  return (
    <div className="item">
      <button type="button" className="grow row" style={{ gap: 12, background: 'none', border: 0, padding: 0, textAlign: 'left', color: 'inherit', font: 'inherit', minWidth: 0, cursor: onEdit ? 'pointer' : 'default' }} onClick={onEdit} disabled={!onEdit}>
        <span className="emoji-badge">{care.emoji || '🐾'}</span>
        <span className="grow" style={{ minWidth: 0 }}>
          <b className="ellipsis" style={{ display: 'block' }}>{care.title}</b>
          <span className="faint ellipsis" style={{ display: 'block' }}>
            {showPet ? `${pet ? `${pet.emoji} ${pet.name}` : '🏠 Casa'} · ` : ''}{scheduleText(care.schedule)}
          </span>
          <span className="faint ellipsis" style={{ display: 'block' }}>{doneText(care, group, user!.uid, day)}</span>
        </span>
      </button>
      <span className="right" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
        {pill}
        {!readOnly && <button type="button" className={`btn small ${status === 'ok' ? 'secondary' : ''}`} onClick={done}>Hecho</button>}
      </span>
    </div>
  );
}

export function CareSheet({ group, pets, care, petId, onClose }: { group: Group; pets: Pet[]; care?: Care; petId?: string | null; onClose: () => void }) {
  const { user } = useAuth();
  const [title, setTitle] = useState(care?.title ?? '');
  const [emoji, setEmoji] = useState(care?.emoji ?? '🐾');
  const [picking, setPicking] = useState(false);
  const [forPet, setForPet] = useState<string>(care ? care.petId ?? '' : petId ?? '');
  const [kind, setKind] = useState<CareSchedule['kind']>(care?.schedule.kind ?? 'every');
  const [every, setEvery] = useState(care?.schedule.kind === 'every' ? care.schedule.days : 1);
  const [days, setDays] = useState<number[]>(care?.schedule.kind === 'weekdays' ? care.schedule.days : [weekday(today())]);

  const schedule: CareSchedule = kind === 'every' ? { kind, days: Math.max(1, every) } : { kind, days: [...days].sort() };

  async function save() {
    if (!title.trim()) return;
    // A shared pet's care carries who outside this CrewDesk may see / mark it.
    const pet = pets.find((p) => p.id === forPet);
    const data = { title: title.trim(), emoji, petId: forPet || null, schedule, viewerIds: pet?.access?.cares?.read ?? [], editorIds: pet?.access?.cares?.write ?? [] };
    if (care) await updateDoc(doc(db, 'groups', group.id, 'cares', care.id), data);
    else await addDoc(collection(db, 'groups', group.id, 'cares'), { ...data, startDay: today(), lastDoneDay: null, lastDoneAt: null, lastDoneBy: null, lateNotifiedFor: null, createdBy: user!.uid, createdAt: serverTimestamp() });
    onClose();
  }

  async function remove() {
    if (!care || !confirm(`¿Eliminar «${care.title}»?`)) return;
    await deleteDoc(doc(db, 'groups', group.id, 'cares', care.id));
    onClose();
  }

  return (
    <Sheet title={care ? 'Editar cuidado' : 'Nuevo cuidado'} onClose={onClose}>
      <div className="row">
        <button type="button" className="emoji-badge" style={{ width: 48, height: 48, cursor: 'pointer', border: '1px solid var(--line)', fontSize: 22 }} onClick={() => setPicking(true)} aria-label="Cambiar emoticono">{emoji}</button>
        <input className="input grow" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Limpiar areneros" aria-label="Qué hay que hacer" autoFocus={!care} maxLength={60} />
      </div>
      {!care && !title && (
        <div className="chips">
          {CARE_IDEAS.map((i) => (
            <button key={i.title} type="button" className="chip" onClick={() => { setTitle(i.title); setEmoji(i.emoji); setKind('every'); setEvery(i.days); }}>{i.emoji} {i.title}</button>
          ))}
        </div>
      )}
      <label className="field">
        Para
        <select className="input" value={forPet} onChange={(e) => setForPet(e.target.value)}>
          <option value="">🏠 Toda la casa</option>
          {pets.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
        </select>
      </label>
      <div className="stack" style={{ gap: 10 }}>
        <span className="field" style={{ marginBottom: -4 }}>Cuándo</span>
        <div className="seg">
          <button type="button" className={kind === 'every' ? 'on' : ''} onClick={() => setKind('every')}>Cada X días</button>
          <button type="button" className={kind === 'weekdays' ? 'on' : ''} onClick={() => setKind('weekdays')}>Días de la semana</button>
        </div>
        {kind === 'every' ? (
          <div className="row" style={{ justifyContent: 'center', gap: 16 }}>
            <button type="button" className="btn small secondary" aria-label="Menos días" onClick={() => setEvery(Math.max(1, every - 1))}>−</button>
            <b style={{ minWidth: 110, textAlign: 'center' }}>{every === 1 ? 'Cada día' : `Cada ${every} días`}</b>
            <button type="button" className="btn small secondary" aria-label="Más días" onClick={() => setEvery(Math.min(90, every + 1))}>+</button>
          </div>
        ) : (
          <div className="weekday-picker" role="group" aria-label="Días de la semana">
            {WEEKDAYS_SHORT.map((w, i) => {
              const on = days.includes(i);
              return (
                <button key={w} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => setDays(on ? (days.length > 1 ? days.filter((d) => d !== i) : days) : [...days, i])}>{w}</button>
              );
            })}
          </div>
        )}
        <p className="faint">{scheduleText(schedule)}. Si no se marca como hecho, al día siguiente pasa a «Atrasado» y os llega un aviso a las 9:00.</p>
      </div>
      <button type="button" className="btn block" onClick={save} disabled={!title.trim()}>Guardar</button>
      {care && <button type="button" className="btn danger block" onClick={remove}>Eliminar cuidado</button>}
      {picking && <EmojiPicker value={emoji} onChange={setEmoji} onClose={() => setPicking(false)} />}
    </Sheet>
  );
}

/** Home "Necesita atención": care tasks due today or late in one group. */
export function CareAttention({ group, cares, pets, canMark }: { group: Group; cares: (Care & { home?: string })[]; pets: (Pet & { home?: string })[]; canMark?: (c: Care & { home: string }) => boolean }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const day = today();
  const due = sortCares(cares.filter((c) => careStatus(c, day) !== 'ok'), day);
  return (
    <>
      {due.map((c) => {
        const late = careStatus(c, day) === 'late';
        const home = c.home ?? group.id;
        const pet = pets.find((p) => p.id === c.petId && (p.home ?? group.id) === home);
        const ref = doc(db, 'groups', home, 'cares', c.id);
        const writable = canMark ? canMark({ ...c, home }) : true;
        const done = async () => {
          const prev = { lastDoneDay: c.lastDoneDay ?? null, lastDoneAt: c.lastDoneAt ?? null, lastDoneBy: c.lastDoneBy ?? null, lastDoneByName: c.lastDoneByName ?? null, lateNotifiedFor: c.lateNotifiedFor ?? null };
          await updateDoc(ref, { lastDoneDay: day, lastDoneAt: Timestamp.now(), lastDoneBy: user!.uid, lastDoneByName: profile?.name ?? '', lateNotifiedFor: null });
          toast({ text: `${c.title}: hecho`, action: { label: 'Deshacer', run: () => updateDoc(ref, prev) } });
        };
        const ago = diffDays(day, dueDay(c));
        return (
          <div key={home + c.id} className="item">
            <span className={`icon-tile ${late ? 'red' : 'amber'}`}>{c.emoji || '🐾'}</span>
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="item-title ellipsis">{c.title}</span>
              <span className="faint ellipsis">{pet ? `${pet.emoji} ${pet.name}` : '🏠 Casa'} · {late ? (ago === 1 ? 'tocaba ayer' : `tocaba hace ${ago} días`) : 'toca hoy'}</span>
            </span>
            {writable && <button type="button" className="btn dark small" onClick={done}>Hecho</button>}
          </div>
        );
      })}
    </>
  );
}
