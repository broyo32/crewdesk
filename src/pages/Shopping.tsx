import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useLive, useLiveDoc } from '../lib/hooks';
import { guessSection, SECTIONS } from '../lib/sections';
import { Icon, PageHeader, Sheet, useToast } from '../components/ui';
import type { Group, ShoppingItem, ShoppingList } from '../lib/types';

const keyOf = (name: string) => name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').slice(0, 60);

export function Shopping() {
  const group = useOutletContext<Group>();
  const { user } = useAuth();
  const uid = user!.uid;
  const toast = useToast();
  const listsQ = useMemo(() => query(collection(db, 'groups', group.id, 'lists'), orderBy('order')), [group.id]);
  const { data: lists, loading: listsLoading } = useLive<ShoppingList>(listsQ, [listsQ]);
  const [listId, setListId] = useState<string | null>(null);
  const current = lists.find((l) => l.id === listId) ?? lists[0];
  const itemsQ = useMemo(() => (current ? query(collection(db, 'groups', group.id, 'items'), where('listId', '==', current.id)) : null), [group.id, current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: items } = useLive<ShoppingItem>(itemsQ, [itemsQ]);
  // Pending items of every list, for the count on each list's tab.
  const pendingQ = useMemo(() => query(collection(db, 'groups', group.id, 'items'), where('done', '==', false)), [group.id]);
  const { data: pendingAll } = useLive<ShoppingItem>(pendingQ, [pendingQ]);
  const pendingOf = (listId: string) => pendingAll.filter((i) => i.listId === listId).length;
  const { data: meta } = useLiveDoc<{ names?: Record<string, { n: string; c: number }> }>(`groups/${group.id}/meta/shopping`);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const [listSheet, setListSheet] = useState<'new' | 'edit' | null>(null);
  const created = useRef(false);

  // First visit: create a default list so nobody starts on an empty screen.
  useEffect(() => {
    if (!listsLoading && lists.length === 0 && !created.current) {
      created.current = true;
      addDoc(collection(db, 'groups', group.id, 'lists'), { name: 'Súper', emoji: '🛒', order: 0, createdAt: serverTimestamp() });
    }
  }, [listsLoading, lists.length, group.id]);

  const pending = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done).sort((a, b) => (b.doneAt?.toMillis() ?? 0) - (a.doneAt?.toMillis() ?? 0));
  const bySection = SECTIONS.map((s) => ({ s, list: pending.filter((i) => (i.section || 'Otros') === s).sort((a, b) => a.name.localeCompare(b.name, 'es')) })).filter((x) => x.list.length);

  const suggestions = useMemo(() => {
    const q = keyOf(text);
    if (q.length < 2 || !meta?.names) return [];
    const inList = new Set(pending.map((i) => keyOf(i.name)));
    return Object.entries(meta.names)
      .filter(([k]) => k.includes(q) && !inList.has(k))
      .sort((a, b) => b[1].c - a[1].c)
      .slice(0, 4)
      .map(([, v]) => v.n);
  }, [text, meta, pending]);

  async function add(name: string) {
    const clean = name.trim();
    if (!clean || !current) return;
    setText('');
    const existing = done.find((i) => keyOf(i.name) === keyOf(clean));
    if (existing) {
      await updateDoc(doc(db, 'groups', group.id, 'items', existing.id), { done: false, doneAt: null, addedBy: uid });
    } else {
      await addDoc(collection(db, 'groups', group.id, 'items'), {
        listId: current.id,
        name: clean.charAt(0).toUpperCase() + clean.slice(1),
        qty: '',
        note: '',
        section: guessSection(clean),
        addedBy: uid,
        done: false,
        doneAt: null,
        createdAt: serverTimestamp(),
      });
    }
    await setDoc(doc(db, 'groups', group.id, 'meta', 'shopping'), { names: { [keyOf(clean)]: { n: clean.charAt(0).toUpperCase() + clean.slice(1), c: increment(1) } } }, { merge: true });
  }

  async function toggle(i: ShoppingItem) {
    await updateDoc(doc(db, 'groups', group.id, 'items', i.id), { done: !i.done, doneAt: i.done ? null : serverTimestamp() });
  }

  async function remove(i: ShoppingItem) {
    const { id, ...rest } = i;
    await deleteDoc(doc(db, 'groups', group.id, 'items', id));
    toast({ text: `«${i.name}» eliminado`, action: { label: 'Deshacer', run: () => setDoc(doc(db, 'groups', group.id, 'items', id), rest) } });
  }

  async function clearDone() {
    const batch = writeBatch(db);
    done.forEach((i) => batch.delete(doc(db, 'groups', group.id, 'items', i.id)));
    await batch.commit();
    const backup = done.map(({ id, ...rest }) => ({ id, rest }));
    toast({
      text: `${done.length} comprados eliminados`,
      action: {
        label: 'Deshacer',
        run: () => {
          const b = writeBatch(db);
          backup.forEach(({ id, rest }) => b.set(doc(db, 'groups', group.id, 'items', id), rest));
          b.commit();
        },
      },
    });
  }

  async function goShopping() {
    if (!current) return;
    await addDoc(collection(db, 'groups', group.id, 'pings'), { type: 'shopping', listId: current.id, listName: current.name, by: uid, createdAt: serverTimestamp() });
    toast({ text: 'Avisado. Que añadan lo que falte 🛒' });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    add(text);
  }

  return (
    <main className="screen">
      <PageHeader
        title="Compra"
        sub={pending.length === 0 ? 'Todo comprado' : `${pending.length} ${pending.length === 1 ? 'producto pendiente' : 'productos pendientes'}`}
        back="/"
        backLabel={`${group.emoji} ${group.name}`}
        action={group.memberIds.length > 1 ? <button type="button" className="btn dark small" style={{ minHeight: 44 }} onClick={goShopping}>🛒 Voy a comprar</button> : undefined}
      />

      <div className="chips">
        {lists.map((l) => (
          <button key={l.id} type="button" className={`chip ${current?.id === l.id ? 'on' : ''}`} onClick={() => (current?.id === l.id ? setListSheet('edit') : setListId(l.id))}>
            {l.emoji} {l.name}
            {pendingOf(l.id) > 0 && <span className="count" aria-label={`${pendingOf(l.id)} pendientes`}>{pendingOf(l.id)}</span>}
          </button>
        ))}
        <button type="button" className="chip" aria-label="Nueva lista" onClick={() => setListSheet('new')}><Icon name="plus" size={16} /></button>
      </div>

      <form onSubmit={submit} style={{ position: 'relative' }}>
        <div className="row">
          <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Añadir producto…" aria-label="Añadir producto" enterKeyHint="done" />
          <button className="round-add" style={{ width: 50, height: 50, boxShadow: 'none' }} aria-label="Añadir" disabled={!text.trim()}><Icon name="plus" size={22} stroke={2.4} /></button>
        </div>
        {suggestions.length > 0 && (
          <div className="suggest">
            {suggestions.map((s) => <button key={s} type="button" onClick={() => add(s)}>{s}</button>)}
          </div>
        )}
      </form>

      {pending.length === 0 && done.length === 0 && <p className="empty tile">La lista está vacía. Escribe arriba lo que haga falta.</p>}

      {bySection.map(({ s, list }) => (
        <section key={s} className="stack">
          <h2>{s}</h2>
          <div className="list">
            {list.map((i) => <Row key={i.id} item={i} group={group} onToggle={toggle} onDelete={remove} onEdit={setEditing} />)}
          </div>
        </section>
      ))}

      {done.length > 0 && (
        <section className="stack">
          <div className="row between">
            <h2>Comprados ({done.length})</h2>
            <button type="button" className="btn small secondary" onClick={clearDone}>Limpiar completados</button>
          </div>
          <div className="list">
            {done.map((i) => <Row key={i.id} item={i} group={group} onToggle={toggle} onDelete={remove} onEdit={setEditing} />)}
          </div>
        </section>
      )}

      {editing && <ItemSheet group={group} item={editing} onClose={() => setEditing(null)} />}
      {listSheet && <ListSheet group={group} list={listSheet === 'edit' ? current : undefined} count={lists.length} itemIds={items.map((i) => i.id)} onClose={() => setListSheet(null)} onCreated={setListId} />}
    </main>
  );
}

function Row({ item, group, onToggle, onDelete, onEdit }: { item: ShoppingItem; group: Group; onToggle: (i: ShoppingItem) => void; onDelete: (i: ShoppingItem) => void; onEdit: (i: ShoppingItem) => void }) {
  const meta = [item.qty, item.note && `«${item.note}»`, group.memberIds.length > 1 && group.memberNames?.[item.addedBy]].filter(Boolean).join(' · ');
  return (
    <div className={`shop-item ${item.done ? 'done' : ''}`}>
      <label>
        <input type="checkbox" className="round-check" checked={item.done} onChange={() => onToggle(item)} aria-label={item.done ? `Desmarcar ${item.name}` : `Marcar ${item.name} como comprado`} />
        <span className="grow" style={{ minWidth: 0 }}>
          <span className="name ellipsis" style={{ display: 'block' }}>{item.name}</span>
          {meta && <span className="faint">{meta}</span>}
        </span>
      </label>
      <button type="button" className="icon-btn plain" aria-label={`Editar ${item.name}`} onClick={() => onEdit(item)}><Icon name="edit" size={18} /></button>
      <button type="button" className="icon-btn plain" aria-label={`Eliminar ${item.name}`} onClick={() => onDelete(item)} style={{ color: 'var(--ink-3)' }}><Icon name="trash" size={19} /></button>
    </div>
  );
}

function ItemSheet({ group, item, onClose }: { group: Group; item: ShoppingItem; onClose: () => void }) {
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(item.qty ?? '');
  const [note, setNote] = useState(item.note ?? '');
  const [section, setSection] = useState(item.section || 'Otros');
  async function save() {
    await updateDoc(doc(db, 'groups', group.id, 'items', item.id), { name: name.trim() || item.name, qty: qty.trim(), note: note.trim(), section });
    onClose();
  }
  return (
    <Sheet title="Producto" onClose={onClose}>
      <label className="field">Nombre<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field">Cantidad<input className="input" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Ej. 2, 1 kg, pack de 6" /></label>
      <label className="field">Nota<input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej. la marca blanca no" /></label>
      <label className="field">Sección
        <select className="input" value={section} onChange={(e) => setSection(e.target.value)}>
          {SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      <button type="button" className="btn block" onClick={save}>Guardar</button>
    </Sheet>
  );
}

function ListSheet({ group, list, count, itemIds, onClose, onCreated }: { group: Group; list?: ShoppingList; count: number; itemIds: string[]; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState(list?.name ?? '');
  const [emoji, setEmoji] = useState(list?.emoji ?? '🛍️');
  const choices = ['🛒', '🛍️', '🧴', '🔧', '💊', '🍼', '🐾', '🎁'];
  async function save() {
    if (!name.trim()) return;
    if (list) await updateDoc(doc(db, 'groups', group.id, 'lists', list.id), { name: name.trim(), emoji });
    else {
      const ref = await addDoc(collection(db, 'groups', group.id, 'lists'), { name: name.trim(), emoji, order: count, createdAt: serverTimestamp() });
      onCreated(ref.id);
    }
    onClose();
  }
  async function del() {
    if (!list || !confirm(`¿Eliminar la lista «${list.name}»? Sus productos se perderán.`)) return;
    const batch = writeBatch(db);
    itemIds.forEach((id) => batch.delete(doc(db, 'groups', group.id, 'items', id)));
    batch.delete(doc(db, 'groups', group.id, 'lists', list.id));
    await batch.commit();
    onClose();
  }
  return (
    <Sheet title={list ? 'Editar lista' : 'Nueva lista'} onClose={onClose}>
      <label className="field">Nombre<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Droguería, Mercadona, Farmacia" autoFocus /></label>
      <div className="row wrap">
        {choices.map((c) => <button key={c} type="button" className={`chip ${c === emoji ? 'on' : ''}`} onClick={() => setEmoji(c)} style={{ fontSize: 20 }}>{c}</button>)}
      </div>
      <button type="button" className="btn block" onClick={save}>Guardar</button>
      {list && count > 1 && <button type="button" className="btn danger block" onClick={del}>Eliminar lista</button>}
    </Sheet>
  );
}
