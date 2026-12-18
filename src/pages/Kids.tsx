import { useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { addDoc, collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { pregnancyWeek, age, DEFAULT_CHECKLIST } from '../lib/kids';
import { useProfiles } from '../lib/shared';
import { AddButton, Icon, PageHeader, Sheet } from '../components/ui';
import { addDays, dateToWall, relativeDay, timeOf, today } from '../lib/time';
import { useGroups } from '../lib/hooks';
import { expand, useEventsOf, type Occurrence } from '../lib/events';
import { useKidLooks } from '../lib/kidLooks';
import { defaultEmoji, nextColor, soft } from '../lib/kidLook';
import type { Child, Group } from '../lib/types';

export function Kids() {
  const group = useOutletContext<Group>();
  const { data: kids, loading } = useProfiles<Child>(group, 'children');
  const [adding, setAdding] = useState(false);
  const looks = useKidLooks();
  const { groups } = useGroups();
  const ids = useMemo(() => groups.map((g) => g.id), [groups]);
  const { events } = useEventsOf(ids);
  const t = today();
  // Next thing on the calendar for each child (two weeks ahead).
  const next = useMemo(() => {
    const occ = expand(events.filter((e) => e.childId), t, addDays(t, 14));
    const now = dateToWall(new Date());
    const m: Record<string, Occurrence> = {};
    for (const o of occ) if (o.event.childId && !m[o.event.childId] && (o.event.allDay ? o.day >= t : o.start >= now)) m[o.event.childId] = o;
    return m;
  }, [events, t]);

  return (
    <main className="screen">
      <PageHeader
        title="Hijos"
        sub={kids.length ? `${kids.length} ${kids.length === 1 ? 'ficha' : 'fichas'}` : 'Embarazo y peques'}
        back="/"
        backLabel={`${group.emoji} ${group.name}`}
        action={kids.length > 0 ? <AddButton label="Añadir" onClick={() => setAdding(true)} /> : undefined}
      />
      {!loading && kids.length === 0 && (
        <div className="hero" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 12 }}>
          <span style={{ fontSize: 36 }}>👶</span>
          <span className="mid">Añade a vuestro peque</span>
          <p style={{ color: 'var(--on-navy-2)', fontSize: 14 }}>O el embarazo, si aún está en camino: semanas, citas, lista de cosas para el bebé, y después tomas, pañales, sueño y medicación.</p>
          <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" /> Añadir</button>
        </div>
      )}
      {kids.length > 0 && (
        <div className="list">
          {kids.map((k) => (
            <Link key={k.home + k.id} to={k.home === group.id ? k.id : `${k.id}?casa=${k.home}`} className="item" style={{ textDecoration: 'none' }}>
              <span className="emoji-badge" style={looks[k.id] ? { background: soft(looks[k.id].color, 0.2), boxShadow: `inset 0 0 0 2px ${looks[k.id].color}` } : undefined}>{looks[k.id]?.emoji ?? defaultEmoji(k)}</span>
              <span className="grow" style={{ minWidth: 0 }}>
                <b style={{ display: 'block' }}>{k.name}</b>
                <span className="faint" style={{ display: 'block' }}>
                  {k.status === 'pregnancy' && k.dueDate ? `Semana ${pregnancyWeek(k.dueDate).week}` : k.birthDate ? age(k.birthDate) : ''}
                  {k.home !== group.id && ` · compartido desde ${k.homeLabel ?? 'otro CrewDesk'}`}
                </span>
                {next[k.id] && (
                  <span className="faint ellipsis" style={{ display: 'block', color: 'var(--ink-2)' }}>
                    Próximo: {next[k.id].event.emoji} {next[k.id].event.title} · {relativeDay(next[k.id].day).toLowerCase()}{next[k.id].event.allDay ? '' : ` ${timeOf(next[k.id].start)}`}
                  </span>
                )}
              </span>
              <Icon name="chevron" size={18} />
            </Link>
          ))}
        </div>
      )}
      {adding && <AddChild group={group} kids={kids.filter((k) => k.home === group.id)} onClose={() => setAdding(false)} />}
    </main>
  );
}

function AddChild({ group, kids, onClose }: { group: Group; kids: (Child & { id: string })[]; onClose: () => void }) {
  const nav = useNavigate();
  const [status, setStatus] = useState<'pregnancy' | 'born'>('pregnancy');
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!date) return;
    setBusy(true);
    const ref = await addDoc(collection(db, 'groups', group.id, 'children'), {
      name: name.trim() || (status === 'pregnancy' ? 'Bebé' : 'Peque'),
      status,
      dueDate: status === 'pregnancy' ? date : null,
      birthDate: status === 'born' ? date : null,
      color: nextColor(kids),
      createdAt: serverTimestamp(),
    });
    if (status === 'pregnancy') {
      const batch = writeBatch(db);
      DEFAULT_CHECKLIST.forEach((text, i) => batch.set(doc(collection(db, ref.path, 'checklist')), { text, done: false, order: i }));
      await batch.commit();
    }
    onClose();
    nav(ref.id);
  }

  return (
    <Sheet title="Añadir" onClose={onClose}>
      <div className="seg">
        <button type="button" className={status === 'pregnancy' ? 'on' : ''} onClick={() => setStatus('pregnancy')}>🤰 En camino</button>
        <button type="button" className={status === 'born' ? 'on' : ''} onClick={() => setStatus('born')}>👶 Ya ha nacido</button>
      </div>
      <label className="field">
        Nombre {status === 'pregnancy' && '(o apodo, se puede cambiar)'}
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={status === 'pregnancy' ? 'Ej. Garbancito' : ''} />
      </label>
      <label className="field">
        {status === 'pregnancy' ? 'Fecha prevista de parto' : 'Fecha de nacimiento'}
        <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} max={status === 'born' ? today() : undefined} />
      </label>
      <button type="button" className="btn block" disabled={!date || busy} onClick={save}>Guardar</button>
    </Sheet>
  );
}
