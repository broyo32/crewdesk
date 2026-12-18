import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useLive } from '../lib/hooks';
import {
  BUDGET_LABEL,
  DEFAULT_LISTS,
  DIFFICULTY_LABEL,
  IDEAS,
  KIND_EMOJI,
  LENGTH_LABEL,
  WHERE_LABEL,
  likedByAll,
  nextSaturday,
  rouletteCandidates,
  sortPlans,
  spin,
  type PlanBudget,
  type PlanItem,
  type PlanKind,
  type PlanLength,
  type PlanList,
  type PlanWhere,
  type Proposal,
  type RouletteFilter,
} from '../lib/plans';
import { relativeDay, today } from '../lib/time';
import { Icon, PageHeader, Sheet, useToast } from '../components/ui';
import type { Group } from '../lib/types';

const nameOf = (g: Group, uid: string) => g.memberNames?.[uid] ?? 'Alguien';
const others = (g: Group, uid: string) => g.memberIds.filter((u) => u !== uid);
const whenText = (p: { day: string; time: string | null }) => `${relativeDay(p.day).toLowerCase()}${p.time ? ` a las ${p.time}` : ''}`;

export function Plans() {
  const group = useOutletContext<Group>();
  const { user } = useAuth();
  const uid = user!.uid;
  const toast = useToast();
  const listsQ = useMemo(() => query(collection(db, 'groups', group.id, 'planLists'), orderBy('order')), [group.id]);
  const { data: lists, loading: listsLoading } = useLive<PlanList>(listsQ, [listsQ]);
  const itemsQ = useMemo(() => collection(db, 'groups', group.id, 'plans'), [group.id]);
  const { data: allItems } = useLive<PlanItem>(itemsQ, [itemsQ]);
  const propQ = useMemo(() => query(collection(db, 'groups', group.id, 'proposals'), where('status', '==', 'pending')), [group.id]);
  const { data: proposals } = useLive<Proposal>(propQ, [propQ]);
  const [listId, setListId] = useState<string | null>(null);
  const current = lists.find((l) => l.id === listId) ?? lists[0];
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<PlanItem | null>(null);
  const [proposing, setProposing] = useState<PlanItem | null>(null);
  const [listSheet, setListSheet] = useState<'new' | 'edit' | null>(null);
  const [roulette, setRoulette] = useState(false);
  const [ideas, setIdeas] = useState(false);
  const created = useRef(false);

  // First visit: the three default lists.
  useEffect(() => {
    if (!listsLoading && lists.length === 0 && !created.current) {
      created.current = true;
      const b = writeBatch(db);
      DEFAULT_LISTS.forEach((l) => b.set(doc(collection(db, 'groups', group.id, 'planLists')), { ...l, createdAt: serverTimestamp() }));
      b.commit();
    }
  }, [listsLoading, lists.length, group.id]);

  const items = sortPlans(allItems.filter((i) => i.listId === current?.id), group.memberIds);
  const pending = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const pendingOf = (id: string) => allItems.filter((i) => i.listId === id && !i.done).length;
  const totalPending = allItems.filter((i) => !i.done && lists.some((l) => l.id === i.listId)).length;

  async function add(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || !current) return;
    setText('');
    await addDoc(collection(db, 'groups', group.id, 'plans'), newItem(current, t, uid));
  }

  async function toggleDone(i: PlanItem) {
    await updateDoc(doc(db, 'groups', group.id, 'plans', i.id), { done: !i.done, doneAt: i.done ? null : serverTimestamp() });
    if (!i.done) toast({ text: `«${i.title}» hecho ✨`, action: { label: 'Deshacer', run: () => updateDoc(doc(db, 'groups', group.id, 'plans', i.id), { done: false, doneAt: null }) } });
  }

  async function toggleLike(i: PlanItem) {
    await updateDoc(doc(db, 'groups', group.id, 'plans', i.id), { likes: i.likes.includes(uid) ? arrayRemove(uid) : arrayUnion(uid) });
  }

  return (
    <main className="screen">
      <PageHeader
        title="Planes"
        sub={totalPending === 0 ? 'Apuntad lo que os apetezca hacer' : `${totalPending} ${totalPending === 1 ? 'plan pendiente' : 'planes pendientes'}`}
        back="/"
        backLabel={`${group.emoji} ${group.name}`}
        action={<button type="button" className="btn dark small" style={{ minHeight: 44 }} onClick={() => setRoulette(true)}>🎲 Ruleta</button>}
      />

      <ProposalCards group={group} uid={uid} proposals={proposals} />

      <div className="chips">
        {lists.map((l) => (
          <button key={l.id} type="button" className={`chip ${current?.id === l.id ? 'on' : ''}`} onClick={() => (current?.id === l.id ? setListSheet('edit') : setListId(l.id))}>
            {l.emoji} {l.name}
            {pendingOf(l.id) > 0 && <span className="count" aria-label={`${pendingOf(l.id)} pendientes`}>{pendingOf(l.id)}</span>}
          </button>
        ))}
        <button type="button" className="chip" aria-label="Nueva lista" onClick={() => setListSheet('new')}><Icon name="plus" size={16} /></button>
      </div>

      {current && (
        <form onSubmit={add}>
          <div className="row">
            <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholderOf(current.kind)} aria-label={`Añadir a ${current.name}`} enterKeyHint="done" />
            <button className="round-add" style={{ width: 50, height: 50, boxShadow: 'none' }} aria-label="Añadir" disabled={!text.trim()}><Icon name="plus" size={22} stroke={2.4} /></button>
          </div>
        </form>
      )}

      {current && pending.length === 0 && done.length === 0 && (
        <p className="empty tile">
          Nada apuntado todavía. Escribe arriba lo que os apetezca
          {IDEAS[current.kind].length > 0 && <> o mira las <button type="button" className="linkish" onClick={() => setIdeas(true)}>ideas de la app</button></>}.
        </p>
      )}

      {pending.length > 0 && (
        <section className="stack">
          <div className="list">
            {pending.map((i) => <PlanRow key={i.id} group={group} uid={uid} item={i} kind={current!.kind} onToggle={toggleDone} onLike={toggleLike} onOpen={setEditing} />)}
          </div>
          {group.memberIds.length > 1 && <p className="faint">Marca con ♥ lo que te apetece. Lo que os apetece a todos sube arriba.</p>}
        </section>
      )}

      {current && IDEAS[current.kind].length > 0 && (pending.length > 0 || done.length > 0) && (
        <button type="button" className="btn secondary block" onClick={() => setIdeas(true)}>💡 Ideas de la app</button>
      )}

      {done.length > 0 && (
        <section className="stack">
          <h2>Hechos ({done.length})</h2>
          <div className="list">
            {done.map((i) => <PlanRow key={i.id} group={group} uid={uid} item={i} kind={current!.kind} onToggle={toggleDone} onLike={toggleLike} onOpen={setEditing} />)}
          </div>
        </section>
      )}

      {editing && current && (
        <ItemSheet
          group={group}
          item={allItems.find((i) => i.id === editing.id) ?? editing}
          kind={lists.find((l) => l.id === editing.listId)?.kind ?? 'custom'}
          onClose={() => setEditing(null)}
          onPropose={(i) => { setEditing(null); setProposing(i); }}
        />
      )}
      {proposing && <ProposeSheet group={group} uid={uid} item={proposing} onClose={() => setProposing(null)} />}
      {roulette && <RouletteSheet group={group} lists={lists} items={allItems} onClose={() => setRoulette(false)} onPropose={(i) => { setRoulette(false); setProposing(i); }} />}
      {ideas && current && <IdeasSheet group={group} uid={uid} list={current} items={allItems} onClose={() => setIdeas(false)} />}
      {listSheet && (
        <ListSheet group={group} list={listSheet === 'edit' ? current : undefined} count={lists.length} itemIds={allItems.filter((i) => i.listId === current?.id).map((i) => i.id)} onClose={() => setListSheet(null)} onCreated={setListId} />
      )}
    </main>
  );
}

function placeholderOf(kind: PlanKind): string {
  return kind === 'trips' ? 'Ej. Ruta a la cascada…' : kind === 'media' ? 'Ej. Dune, The Bear…' : kind === 'day' ? 'Ej. Cena en el japonés nuevo…' : 'Añadir…';
}

function newItem(list: PlanList, title: string, uid: string, extra: Partial<PlanItem> = {}) {
  return {
    listId: list.id,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    emoji: KIND_EMOJI[list.kind],
    note: '',
    link: '',
    by: uid,
    likes: [],
    done: false,
    doneAt: null,
    createdAt: serverTimestamp(),
    ...extra,
  };
}

function metaOf(item: PlanItem, kind: PlanKind): string[] {
  const w = item.where && kind !== 'media' && kind !== 'trips' ? WHERE_LABEL[item.where] : null;
  return [
    item.mediaType === 'serie' ? 'Serie' : item.mediaType === 'peli' ? 'Película' : null,
    item.platform,
    item.location,
    w,
    item.length ? LENGTH_LABEL[item.length] : null,
    item.difficulty ? DIFFICULTY_LABEL[item.difficulty] : null,
    item.budget != null ? BUDGET_LABEL[item.budget] : null,
    item.season,
  ].filter((x): x is string => !!x);
}

function PlanRow({ group, uid, item, kind, onToggle, onLike, onOpen }: { group: Group; uid: string; item: PlanItem; kind: PlanKind; onToggle: (i: PlanItem) => void; onLike: (i: PlanItem) => void; onOpen: (i: PlanItem) => void }) {
  const mine = item.likes.includes(uid);
  const all = likedByAll(item, group.memberIds);
  const meta = metaOf(item, kind);
  if (group.memberIds.length > 1 && item.by) meta.push(item.by === uid ? 'Tu idea' : `Idea de ${nameOf(group, item.by)}`);
  const multi = group.memberIds.length > 1;
  return (
    <div className={`shop-item ${item.done ? 'done' : ''}`}>
      <label style={{ flex: 'none' }}>
        <input type="checkbox" className="round-check" checked={item.done} onChange={() => onToggle(item)} aria-label={item.done ? `Desmarcar ${item.title}` : `Marcar ${item.title} como hecho`} />
      </label>
      <button type="button" className="plan-main" onClick={() => onOpen(item)}>
        <span className="name ellipsis" style={{ display: 'block' }}>{item.emoji ? `${item.emoji} ` : ''}{item.title}</span>
        {meta.length > 0 && <span className="faint ellipsis" style={{ display: 'block' }}>{meta.join(' · ')}</span>}
      </button>
      {!item.done && (
        <button type="button" className={`heart ${mine ? 'on' : ''} ${all ? 'all' : ''}`} aria-pressed={mine} aria-label={mine ? `Quitar corazón de ${item.title}` : `Me apetece ${item.title}`} onClick={() => onLike(item)}>
          {all ? '💞' : mine ? '❤️' : '🤍'}
          {multi && item.likes.length > 0 && !all && <span>{item.likes.length}</span>}
        </button>
      )}
    </div>
  );
}

// ---------- Item details ----------

function ItemSheet({ group, item, kind, onClose, onPropose }: { group: Group; item: PlanItem; kind: PlanKind; onClose: () => void; onPropose: (i: PlanItem) => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    title: item.title,
    emoji: item.emoji ?? '',
    note: item.note ?? '',
    link: item.link ?? '',
    location: item.location ?? '',
    platform: item.platform ?? '',
    season: item.season ?? '',
    where: item.where ?? null,
    length: item.length ?? null,
    budget: item.budget ?? null,
    mediaType: item.mediaType ?? null,
    difficulty: item.difficulty ?? null,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const toggle = <K extends 'where' | 'length' | 'budget' | 'mediaType' | 'difficulty'>(k: K, v: (typeof f)[K]) => set(k, f[k] === v ? null : v);
  const ref = doc(db, 'groups', group.id, 'plans', item.id);

  async function save() {
    const link = f.link.trim();
    await updateDoc(ref, {
      ...f,
      title: f.title.trim() || item.title,
      emoji: f.emoji.trim(),
      note: f.note.trim(),
      link: link && !/^https?:\/\//i.test(link) ? `https://${link}` : link,
      location: f.location.trim(),
      platform: f.platform.trim(),
      season: f.season.trim(),
    });
    onClose();
  }
  async function remove() {
    const { id, ...rest } = item;
    await deleteDoc(ref);
    onClose();
    toast({ text: `«${item.title}» eliminado`, action: { label: 'Deshacer', run: () => setDoc(doc(db, 'groups', group.id, 'plans', id), rest) } });
  }

  const showWhere = kind === 'day' || kind === 'custom';
  return (
    <Sheet title="Plan" onClose={onClose}>
      <div className="row">
        <input className="input" style={{ width: 58, textAlign: 'center', fontSize: 22, padding: 0 }} value={f.emoji} onChange={(e) => set('emoji', [...e.target.value].slice(-2).join(''))} aria-label="Emoticono" />
        <input className="input grow" value={f.title} onChange={(e) => set('title', e.target.value)} aria-label="Título" />
      </div>
      {kind === 'media' && (
        <>
          <Seg label="Tipo" value={f.mediaType} options={[['peli', 'Película'], ['serie', 'Serie']]} onPick={(v) => toggle('mediaType', v)} />
          <label className="field">Dónde verla<input className="input" value={f.platform} onChange={(e) => set('platform', e.target.value)} placeholder="Ej. Netflix, Filmin, cine" /></label>
        </>
      )}
      {kind !== 'media' && <label className="field">Lugar<input className="input" value={f.location} onChange={(e) => set('location', e.target.value)} placeholder={kind === 'trips' ? 'Ej. Sierra de Guadarrama' : 'Ej. Malasaña'} /></label>}
      {showWhere && <Seg label="Dónde" value={f.where} options={Object.entries(WHERE_LABEL) as [PlanWhere, string][]} onPick={(v) => toggle('where', v)} />}
      {kind !== 'media' && <Seg label="Duración" value={f.length} options={Object.entries(LENGTH_LABEL) as [PlanLength, string][]} onPick={(v) => toggle('length', v)} />}
      {kind === 'trips' && <Seg label="Dificultad" value={f.difficulty} options={Object.entries(DIFFICULTY_LABEL) as ['facil' | 'media' | 'dificil', string][]} onPick={(v) => toggle('difficulty', v)} />}
      {kind !== 'media' && <Seg label="Presupuesto" value={f.budget} options={([0, 1, 2, 3] as PlanBudget[]).map((b) => [b, BUDGET_LABEL[b]] as [PlanBudget, string])} onPick={(v) => toggle('budget', v)} />}
      {kind === 'trips' && <label className="field">Mejor época<input className="input" value={f.season} onChange={(e) => set('season', e.target.value)} placeholder="Ej. primavera, con nieve" /></label>}
      <label className="field">Enlace<input className="input" value={f.link} onChange={(e) => set('link', e.target.value)} placeholder="Web, ruta de Wikiloc, tráiler…" inputMode="url" /></label>
      {item.link && <a className="btn secondary small" href={item.link} target="_blank" rel="noreferrer" style={{ alignSelf: 'flex-start' }}><Icon name="link" size={16} /> Abrir enlace</a>}
      <label className="field">Nota<textarea className="input" rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="Ej. reservar con antelación" /></label>
      <button type="button" className="btn block" onClick={save}>Guardar</button>
      {!item.done && <button type="button" className="btn dark block" onClick={() => onPropose(item)}>📅 {group.memberIds.length > 1 ? 'Proponer un día' : 'Poner en el calendario'}</button>}
      <button type="button" className="btn danger block" onClick={remove}>Eliminar</button>
    </Sheet>
  );
}

function Seg<T extends string | number>({ label, value, options, onPick }: { label: string; value: T | null; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="field">
      {label}
      <div className="seg" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={String(v)} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onPick(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

// ---------- Proposals ----------

function ProposeSheet({ group, uid, item, onClose }: { group: Group; uid: string; item: PlanItem; onClose: () => void }) {
  const toast = useToast();
  const [day, setDay] = useState(nextSaturday(today()));
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState(false);
  const alone = group.memberIds.length < 2;
  const partner = others(group, uid);
  const to = partner.length === 1 ? nameOf(group, partner[0]) : 'los demás';

  async function send() {
    if (!day) return;
    setBusy(true);
    const base = { itemId: item.id, title: item.title, emoji: item.emoji || '✨', day, time: time || null, location: item.location ?? '' };
    try {
      if (alone) {
        await addDoc(collection(db, 'groups', group.id, 'events'), eventFrom(base, uid));
        toast({ text: 'Añadido al calendario' });
      } else {
        await addDoc(collection(db, 'groups', group.id, 'proposals'), { ...base, by: uid, status: 'pending', answeredBy: null, eventId: null, createdAt: serverTimestamp() });
        await addDoc(collection(db, 'groups', group.id, 'pings'), { type: 'plan', title: `${base.emoji} ${base.title}`, when: whenText(base), by: uid, createdAt: serverTimestamp() });
        toast({ text: `Propuesta enviada a ${to}` });
      }
      onClose();
    } catch (e) {
      console.error(e);
      toast({ text: 'No se ha podido enviar' });
      setBusy(false);
    }
  }

  return (
    <Sheet title={alone ? 'Poner en el calendario' : `Proponer a ${to}`} onClose={onClose}>
      <p style={{ margin: 0, fontWeight: 700 }}>{item.emoji} {item.title}</p>
      <label className="field">Día<input className="input" type="date" value={day} min={today()} onChange={(e) => setDay(e.target.value)} /></label>
      <label className="field">Hora (opcional)<input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      {!alone && <p className="faint">{to.charAt(0).toUpperCase() + to.slice(1)} recibirá un aviso. Si acepta, se crea el evento en el calendario.</p>}
      <button type="button" className="btn block" onClick={send} disabled={!day || busy}>{alone ? 'Añadir' : `¿Vamos ${whenText({ day, time: time || null })}?`}</button>
    </Sheet>
  );
}

type ProposalBase = Pick<Proposal, 'title' | 'emoji' | 'day' | 'time' | 'location'>;

function eventFrom(p: ProposalBase, uid: string) {
  return {
    title: p.title,
    emoji: p.emoji,
    allDay: !p.time,
    start: `${p.day}T${p.time || '00:00'}`,
    endTime: null,
    location: p.location ?? '',
    note: '',
    recurrence: null,
    exdates: [],
    remindMinutes: p.time ? 60 : null,
    forUids: [],
    childId: null,
    petId: null,
    // The plan's own notice replaces the usual "new event" one.
    fromPlan: true,
    createdBy: uid,
    createdAt: serverTimestamp(),
  };
}

export async function answerProposal(group: Group, uid: string, p: Proposal, accept: boolean) {
  let eventId: string | null = null;
  if (accept) eventId = (await addDoc(collection(db, 'groups', group.id, 'events'), eventFrom(p, uid))).id;
  await updateDoc(doc(db, 'groups', group.id, 'proposals', p.id), { status: accept ? 'accepted' : 'declined', answeredBy: uid, eventId, answeredAt: serverTimestamp() });
  await addDoc(collection(db, 'groups', group.id, 'pings'), { type: 'plan_answer', accepted: accept, to: p.by, title: `${p.emoji} ${p.title}`, when: whenText(p), day: p.day, by: uid, createdAt: serverTimestamp() });
}

function ProposalCards({ group, uid, proposals }: { group: Group; uid: string; proposals: Proposal[] }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (!proposals.length) return null;
  async function answer(p: Proposal, accept: boolean) {
    setBusy(p.id);
    try {
      await answerProposal(group, uid, p, accept);
      toast({ text: accept ? '¡Hecho! Está en el calendario 📅' : 'Propuesta rechazada' });
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="stack">
      {proposals.map((p) => (
        <div key={p.id} className="tile cyan" style={{ gap: 10 }}>
          <span className="faint" style={{ color: 'var(--cyan-text)' }}>{p.by === uid ? 'Tu propuesta' : `${nameOf(group, p.by)} propone`}</span>
          <b style={{ fontSize: 17 }}>{p.emoji} {p.title}</b>
          <span>¿Vamos {whenText(p)}?</span>
          {p.by === uid ? (
            <div className="row between">
              <span className="faint">Esperando respuesta…</span>
              <button type="button" className="btn small secondary" onClick={() => deleteDoc(doc(db, 'groups', group.id, 'proposals', p.id))}>Retirar</button>
            </div>
          ) : (
            <div className="row">
              <button type="button" className="btn small dark grow" disabled={busy === p.id} onClick={() => answer(p, true)}>👍 ¡Vamos!</button>
              <button type="button" className="btn small secondary grow" disabled={busy === p.id} onClick={() => answer(p, false)}>Ahora no</button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

// ---------- Roulette ----------

function RouletteSheet({ group, lists, items, onClose, onPropose }: { group: Group; lists: PlanList[]; items: PlanItem[]; onClose: () => void; onPropose: (i: PlanItem) => void }) {
  const [f, setF] = useState<RouletteFilter>({ listId: null, where: null, length: null, maxBudget: null });
  const [shown, setShown] = useState<PlanItem | null>(null);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<number | null>(null);
  const candidates = rouletteCandidates(items.filter((i) => lists.some((l) => l.id === i.listId)), lists, f);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function go() {
    if (!candidates.length || spinning) return;
    const pick = spin(candidates);
    setSpinning(true);
    let n = 0;
    timer.current = window.setInterval(() => {
      n++;
      if (n >= 12) {
        clearInterval(timer.current!);
        setShown(pick);
        setSpinning(false);
      } else setShown(candidates[Math.floor(Math.random() * candidates.length)]);
    }, 70 + n * 6);
  }
  const listOf = (i: PlanItem) => lists.find((l) => l.id === i.listId);

  return (
    <Sheet title="🎲 Ruleta de planes" onClose={onClose}>
      <div className="chips" style={{ margin: 0 }}>
        <button type="button" className={`chip ${!f.listId ? 'on' : ''}`} onClick={() => setF({ ...f, listId: null })}>Todas</button>
        {lists.map((l) => <button key={l.id} type="button" className={`chip ${f.listId === l.id ? 'on' : ''}`} onClick={() => setF({ ...f, listId: l.id })}>{l.emoji} {l.name}</button>)}
      </div>
      <Seg label="Dónde" value={f.where ?? 'any'} options={[['any', 'Me da igual'], ['casa', '🏠 En casa'], ['fuera', '🌳 Fuera']]} onPick={(v) => setF({ ...f, where: v === 'any' ? null : (v as PlanWhere) })} />
      <Seg label="Tiempo" value={f.length ?? 'any'} options={[['any', 'Igual'], ['rato', 'Un rato'], ['medio', 'Medio día'], ['dia', 'Día entero']]} onPick={(v) => setF({ ...f, length: v === 'any' ? null : (v as PlanLength) })} />
      <Seg label="Presupuesto" value={f.maxBudget ?? -1} options={[[-1, 'Igual'], [0, 'Gratis'], [1, 'Hasta €'], [2, 'Hasta €€']]} onPick={(v) => setF({ ...f, maxBudget: v < 0 ? null : (v as PlanBudget) })} />

      <div className={`roulette ${spinning ? 'spinning' : ''}`} aria-live="polite">
        {shown ? (
          <>
            <span style={{ fontSize: 40 }}>{shown.emoji || listOf(shown)?.emoji}</span>
            <b>{shown.title}</b>
            {!spinning && <span className="faint">{[listOf(shown)?.name, ...metaOf(shown, listOf(shown)?.kind ?? 'custom')].filter(Boolean).join(' · ')}</span>}
            {!spinning && likedByAll(shown, group.memberIds) && <span className="pill cyan">💞 Os apetece a los dos</span>}
          </>
        ) : (
          <span className="faint">{candidates.length ? `${candidates.length} ${candidates.length === 1 ? 'plan posible' : 'planes posibles'}. Los que tienen ♥ salen más.` : 'Ningún plan encaja con estos filtros.'}</span>
        )}
      </div>

      {shown && !spinning ? (
        <div className="row">
          <button type="button" className="btn secondary grow" onClick={go}>Otra vez</button>
          <button type="button" className="btn dark grow" onClick={() => onPropose(shown)}>📅 {group.memberIds.length > 1 ? 'Proponer' : 'Al calendario'}</button>
        </div>
      ) : (
        <button type="button" className="btn block" disabled={!candidates.length || spinning} onClick={go}>🎲 Girar</button>
      )}
    </Sheet>
  );
}

// ---------- Ideas ----------

function IdeasSheet({ group, uid, list, items, onClose }: { group: Group; uid: string; list: PlanList; items: PlanItem[]; onClose: () => void }) {
  const toast = useToast();
  const have = new Set(items.filter((i) => i.listId === list.id).map((i) => i.title.toLowerCase()));
  const ideas = IDEAS[list.kind].filter((i) => !have.has(i.title.toLowerCase()));
  async function add(idea: (typeof ideas)[number]) {
    await addDoc(collection(db, 'groups', group.id, 'plans'), newItem(list, idea.title, uid, { emoji: idea.emoji, ...idea.extra }));
    toast({ text: `Añadido a ${list.name}` });
  }
  return (
    <Sheet title={`Ideas · ${list.name}`} onClose={onClose}>
      {ideas.length === 0 ? (
        <p className="empty">Ya tenéis todas las ideas de la app en esta lista.</p>
      ) : (
        <div className="list">
          {ideas.map((i) => (
            <div key={i.title} className="item">
              <span className="emoji-badge">{i.emoji}</span>
              <span className="grow item-title">{i.title}</span>
              <button type="button" className="btn small secondary" onClick={() => add(i)}>Añadir</button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

// ---------- Lists ----------

function ListSheet({ group, list, count, itemIds, onClose, onCreated }: { group: Group; list?: PlanList; count: number; itemIds: string[]; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState(list?.name ?? '');
  const [emoji, setEmoji] = useState(list?.emoji ?? '✨');
  const choices = ['✨', '🥾', '🎬', '☀️', '🍽️', '✈️', '📚', '🎮', '🎨', '🏃'];
  async function save() {
    if (!name.trim()) return;
    if (list) await updateDoc(doc(db, 'groups', group.id, 'planLists', list.id), { name: name.trim(), emoji });
    else {
      const ref = await addDoc(collection(db, 'groups', group.id, 'planLists'), { name: name.trim(), emoji, kind: 'custom', order: count, createdAt: serverTimestamp() });
      onCreated(ref.id);
    }
    onClose();
  }
  async function del() {
    if (!list || !confirm(`¿Eliminar la lista «${list.name}»? Sus planes se perderán.`)) return;
    const batch = writeBatch(db);
    itemIds.forEach((id) => batch.delete(doc(db, 'groups', group.id, 'plans', id)));
    batch.delete(doc(db, 'groups', group.id, 'planLists', list.id));
    await batch.commit();
    onClose();
  }
  return (
    <Sheet title={list ? 'Editar lista' : 'Nueva lista'} onClose={onClose}>
      <label className="field">Nombre<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Restaurantes, Viajes, Libros" autoFocus /></label>
      <div className="row wrap">
        {choices.map((c) => <button key={c} type="button" className={`chip ${c === emoji ? 'on' : ''}`} onClick={() => setEmoji(c)} style={{ fontSize: 20 }}>{c}</button>)}
      </div>
      <button type="button" className="btn block" onClick={save}>Guardar</button>
      {list && count > 1 && <button type="button" className="btn danger block" onClick={del}>Eliminar lista</button>}
    </Sheet>
  );
}

