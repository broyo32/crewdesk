// Reminders on the home screen: personal ones (users/{uid}/reminders) and
// shared ones (groups/{gid}/reminders), which are done for everyone at once.
import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useNow } from '../lib/hooks';
import { dateToWall, relativeDay, timeOf, wallToDate } from '../lib/time';
import { Sheet, useToast } from './ui';
import type { Group, Reminder } from '../lib/types';
import { arrange, move } from '../lib/reminderOrder';

/** How long a done reminder stays visible as "Hecho por …". */
const SHOW_DONE_MS = 12 * 3600000;

type Owner = { kind: 'me' } | { kind: 'group'; group: Group };
export type ReminderItem = Reminder & { owner: Owner; path: string };

export function useReminders(uid: string, groups: Group[]): ReminderItem[] {
  const key = groups.map((g) => g.id).join(',');
  const [byOwner, setByOwner] = useState<Record<string, ReminderItem[]>>({});
  useEffect(() => {
    const sources: { id: string; path: string; owner: Owner }[] = [
      { id: 'me', path: `users/${uid}/reminders`, owner: { kind: 'me' } },
      ...groups.map((g) => ({ id: g.id, path: `groups/${g.id}/reminders`, owner: { kind: 'group' as const, group: g } })),
    ];
    const unsubs = sources.map((s) =>
      onSnapshot(
        collection(db, s.path),
        (snap) => setByOwner((all) => ({ ...all, [s.id]: snap.docs.map((d) => ({ ...(d.data() as Reminder), id: d.id, owner: s.owner, path: `${s.path}/${d.id}` })) })),
        () => {},
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, key]);
  const ids = new Set(['me', ...groups.map((g) => g.id)]);
  return Object.entries(byOwner).filter(([k]) => ids.has(k)).flatMap(([, v]) => v);
}

export function RemindersSection({ uid, groups }: { uid: string; groups: Group[] }) {
  const all = useReminders(uid, groups);
  const now = useNow();
  const [sheet, setSheet] = useState<{ item?: ReminderItem } | null>(null);
  const [sorting, setSorting] = useState(false);
  const { high, normal, done } = useMemo(
    () => arrange(all.filter((r) => !r.done || (r.doneAt && now.getTime() - r.doneAt.toMillis() < SHOW_DONE_MS))),
    [all, now],
  );
  const pending = high.length + normal.length;
  const visible = [...high, ...normal, ...done];

  /** Moves a reminder within its level and saves the new order of that level. */
  async function reorder(level: ReminderItem[], from: number, to: number) {
    const next = move(level, from, to);
    const batch = writeBatch(db);
    next.forEach((r, i) => { if (r.order !== i) batch.update(doc(db, r.path), { order: i }); });
    await batch.commit();
  }
  const rows = (level: ReminderItem[]) => level.map((r, i) => (
    <ReminderRow key={r.path} r={r} uid={uid} now={now} onEdit={() => setSheet({ item: r })}
      sort={sorting ? { up: i > 0 ? () => reorder(level, i, i - 1) : undefined, down: i < level.length - 1 ? () => reorder(level, i, i + 1) : undefined } : undefined} />
  ));

  return (
    <section className="stack">
      <div className="row between">
        <h2>Recordatorios{pending ? ` · ${pending}` : ''}</h2>
        <span className="row" style={{ gap: 6 }}>
          {pending > 1 && <button type="button" className={`btn small ${sorting ? 'dark' : 'secondary'}`} onClick={() => setSorting(!sorting)}>{sorting ? 'Listo' : 'Ordenar'}</button>}
          {!sorting && <button type="button" className="btn small secondary" onClick={() => setSheet({})}>Añadir</button>}
        </span>
      </div>
      {visible.length === 0 ? (
        <p className="empty tile">Nada pendiente. Apunta aquí lo que no se te puede olvidar.</p>
      ) : (
        <>
          {high.length > 0 && (
            <>
              <span className="level-label">⭐ Importante</span>
              <div className="list">{rows(high)}</div>
            </>
          )}
          {(normal.length > 0 || done.length > 0) && (
            <>
              {high.length > 0 && <span className="level-label">Normal</span>}
              <div className="list">
                {rows(normal)}
                {!sorting && done.map((r) => <ReminderRow key={r.path} r={r} uid={uid} now={now} onEdit={() => setSheet({ item: r })} />)}
              </div>
            </>
          )}
          {sorting && <p className="faint">Mueve con las flechas dentro de cada nivel. Para cambiar de nivel, toca la ⭐.</p>}
        </>
      )}
      {sheet && <ReminderSheet uid={uid} groups={groups} item={sheet.item} onClose={() => setSheet(null)} />}
    </section>
  );
}

function ReminderRow({ r, uid, now, onEdit, sort }: { r: ReminderItem; uid: string; now: Date; onEdit: () => void; sort?: { up?: () => void; down?: () => void } }) {
  const toast = useToast();
  const ref = doc(db, r.path);
  const overdue = !r.done && !!r.at && r.at <= dateToWall(now);
  const shared = r.owner.kind === 'group' ? r.owner.group : null;
  const doneBy = r.doneBy === uid ? 'ti' : shared?.memberNames?.[r.doneBy ?? ''] ?? '';

  async function toggle() {
    if (r.done) {
      await updateDoc(ref, { done: false, doneBy: null, doneAt: null });
      return;
    }
    await updateDoc(ref, { done: true, doneBy: uid, doneAt: Timestamp.now(), pushAt: null });
    toast({ text: 'Hecho', action: { label: 'Deshacer', run: () => updateDoc(ref, { done: false, doneBy: null, doneAt: null, pushAt: r.at && r.at > dateToWall(new Date()) ? Timestamp.fromDate(wallToDate(r.at)) : null }) } });
  }

  const meta = [
    r.at ? `${relativeDay(r.at.slice(0, 10), now)} · ${timeOf(r.at)}` : '',
    shared ? `${shared.emoji} ${shared.name}` : 'Solo tú',
  ].filter(Boolean).join(' · ');

  return (
    <div className={`shop-item ${r.done ? 'done' : ''}`}>
      <label>
        <input type="checkbox" className="round-check" checked={r.done} onChange={toggle} aria-label={r.done ? `Desmarcar ${r.text}` : `Marcar ${r.text} como hecho`} />
        <span className="grow" style={{ minWidth: 0 }}>
          <span className="name ellipsis" style={{ display: 'block' }}>{r.text}</span>
          <span className="faint" style={overdue ? { color: 'var(--red-text)', fontWeight: 600 } : undefined}>
            {r.done ? `Hecho por ${doneBy}${shared ? ` · ${shared.emoji} ${shared.name}` : ''}` : meta}
          </span>
        </span>
      </label>
      {!r.done && (
        <button type="button" className={`star ${r.priority === 'high' ? 'on' : ''}`} aria-pressed={r.priority === 'high'} aria-label={r.priority === 'high' ? `Quitar importante a ${r.text}` : `Marcar ${r.text} como importante`}
          onClick={() => updateDoc(ref, { priority: r.priority === 'high' ? null : 'high', order: null })}>{r.priority === 'high' ? '★' : '☆'}</button>
      )}
      {sort ? (
        <span className="row" style={{ gap: 0 }}>
          <button type="button" className="icon-btn plain" style={{ width: 36 }} aria-label={`Subir ${r.text}`} disabled={!sort.up} onClick={sort.up}>↑</button>
          <button type="button" className="icon-btn plain" style={{ width: 36 }} aria-label={`Bajar ${r.text}`} disabled={!sort.down} onClick={sort.down}>↓</button>
        </span>
      ) : !r.done && (
        <button type="button" className="icon-btn plain" style={{ width: 36, color: 'var(--ink-3)' }} aria-label={`Editar ${r.text}`} onClick={onEdit}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" /></svg>
        </button>
      )}
    </div>
  );
}

function ReminderSheet({ uid, groups, item, onClose }: { uid: string; groups: Group[]; item?: ReminderItem; onClose: () => void }) {
  const [text, setText] = useState(item?.text ?? '');
  const [dated, setDated] = useState(!!item?.at);
  const [at, setAt] = useState(item?.at ?? dateToWall(new Date(Date.now() + 3600000)).slice(0, 14) + '00');
  const [owner, setOwner] = useState(item ? (item.owner.kind === 'me' ? 'me' : item.owner.group.id) : 'me');
  const [high, setHigh] = useState(item?.priority === 'high');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!text.trim()) return;
    setBusy(true);
    const when = dated && at ? at : null;
    const changedLevel = !!item && (item.priority === 'high') !== high;
    const data = {
      text: text.trim(),
      at: when,
      priority: high ? ('high' as const) : null,
      // Changing level puts it back in date order in its new level.
      ...(changedLevel ? { order: null } : {}),
      // Only future times get a notification.
      pushAt: when && wallToDate(when).getTime() > Date.now() ? Timestamp.fromDate(wallToDate(when)) : null,
    };
    const path = owner === 'me' ? `users/${uid}/reminders` : `groups/${owner}/reminders`;
    if (item && item.path.startsWith(path + '/')) {
      await updateDoc(doc(db, item.path), data);
    } else {
      // New, or moved to another owner: recreate it there.
      await addDoc(collection(db, path), { ...data, done: false, doneBy: null, doneAt: null, createdBy: uid, createdAt: item?.createdAt ?? serverTimestamp() });
      if (item) await deleteDoc(doc(db, item.path));
    }
    onClose();
  }

  async function remove() {
    if (!item) return;
    await deleteDoc(doc(db, item.path));
    onClose();
  }

  return (
    <Sheet title={item ? 'Editar recordatorio' : 'Nuevo recordatorio'} onClose={onClose}>
      <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ej. Llamar al seguro" aria-label="Qué hay que recordar" autoFocus={!item} maxLength={140} />
      <label className="field">
        Para
        <select className="input" value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="me">Solo yo</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name} (todos)</option>)}
        </select>
      </label>
      <div className="seg" role="group" aria-label="Prioridad">
        <button type="button" className={!high ? 'on' : ''} aria-pressed={!high} onClick={() => setHigh(false)}>Normal</button>
        <button type="button" className={high ? 'on' : ''} aria-pressed={high} onClick={() => setHigh(true)}>⭐ Importante</button>
      </div>
      {owner !== 'me' && <p className="faint">Les aparece a todos. Cuando alguien lo marque como hecho, se quita para todos.</p>}
      <div className="list">
        <label className="item" style={{ cursor: 'pointer' }}>
          <span className="grow item-title">Avisar a una hora</span>
          <input type="checkbox" className="switch" checked={dated} onChange={(e) => setDated(e.target.checked)} />
        </label>
      </div>
      {dated && <input type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} aria-label="Fecha y hora" />}
      <button type="button" className="btn block" onClick={save} disabled={busy || !text.trim() || (dated && !at)}>Guardar</button>
      {item && <button type="button" className="btn danger block" onClick={remove}>Eliminar</button>}
    </Sheet>
  );
}
