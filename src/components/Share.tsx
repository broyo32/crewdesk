// "Compartir con otros CrewDesks" block of a child's or pet's Ficha.
import { useState } from 'react';
import { useGroups } from '../lib/hooks';
import { PARTS, type Part, type ProfileKind, type Share, type Shares } from '../lib/sharing';
import { setShare } from '../lib/shared';
import { Sheet, useToast } from './ui';
import type { Group } from '../lib/types';

function summary(kind: ProfileKind, s: Share): string {
  const parts = PARTS[kind].filter((p) => s.parts.includes(p.part)).map((p) => p.label.split(' (')[0]);
  return `${parts.length ? parts.join(', ') : 'Solo sus eventos'} · ${s.edit ? 'puede editar' : 'solo ver'}`;
}

export function ShareSection({ kind, home, id, name, shares }: { kind: ProfileKind; home: Group; id: string; name: string; shares?: Shares }) {
  const { groups } = useGroups();
  const [editing, setEditing] = useState<Pick<Group, 'id' | 'memberIds' | 'name' | 'emoji'> | null>(null);
  const mine = groups.filter((g) => g.id !== home.id);
  // Shared with CrewDesks I'm not in (another member shared it): listed so it can be stopped.
  const unknown = Object.keys(shares ?? {}).filter((gid) => !groups.some((g) => g.id === gid));

  return (
    <section className="stack">
      <h2>Compartir con otros CrewDesks</h2>
      <p className="faint">
        Sigue siendo una sola ficha, en {home.emoji} {home.name}. Si la compartes, en ese CrewDesk aparecerá {name} con lo que elijas. Las citas y eventos se ven según dónde los creéis: los de otro CrewDesk vinculados a {name}, sus miembros.
      </p>
      {mine.length === 0 && unknown.length === 0 ? (
        <p className="empty tile">No tienes otros CrewDesks con los que compartir.</p>
      ) : (
        <div className="list">
          {mine.map((g) => {
            const s = shares?.[g.id];
            return (
              <button key={g.id} type="button" className="item" style={{ width: '100%', border: 0, font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => setEditing(g)}>
                <span className="icon-tile">{g.emoji || '🏠'}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="item-title ellipsis">{g.name}</span>
                  <span className="faint ellipsis" style={{ display: 'block' }}>{s ? summary(kind, s) : 'No compartido'}</span>
                </span>
                <span className={`pill ${s ? 'cyan' : 'grey'}`}>{s ? 'Compartido' : 'Compartir'}</span>
              </button>
            );
          })}
          {unknown.map((gid) => (
            <button key={gid} type="button" className="item" style={{ width: '100%', border: 0, font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => setEditing({ id: gid, memberIds: shares![gid].uids, name: 'Otro CrewDesk', emoji: '👥' })}>
              <span className="icon-tile">👥</span>
              <span className="grow"><span className="item-title">Otro CrewDesk</span><span className="faint" style={{ display: 'block' }}>{summary(kind, shares![gid])}</span></span>
              <span className="pill cyan">Compartido</span>
            </button>
          ))}
        </div>
      )}
      {editing && <ShareSheet kind={kind} home={home} id={id} name={name} shares={shares} target={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function ShareSheet({ kind, home, id, name, shares, target, onClose }: { kind: ProfileKind; home: Group; id: string; name: string; shares?: Shares; target: Pick<Group, 'id' | 'memberIds' | 'name' | 'emoji'>; onClose: () => void }) {
  const toast = useToast();
  const current = shares?.[target.id];
  const [parts, setParts] = useState<Part[]>(current?.parts ?? []);
  const [edit, setEdit] = useState(current?.edit ?? false);
  const [busy, setBusy] = useState(false);

  async function save(share: { parts: Part[]; edit: boolean } | null) {
    setBusy(true);
    try {
      await setShare(kind, home, id, shares, target, share);
      toast({ text: share ? `${name} compartido con ${target.name}` : `${name} ya no se comparte con ${target.name}` });
      onClose();
    } catch (e) {
      console.error(e);
      toast({ text: 'No se ha podido guardar. Revisa tu conexión.' });
      setBusy(false);
    }
  }

  return (
    <Sheet title={`${target.emoji} ${target.name}`} onClose={onClose}>
      <p className="muted">Qué pueden ver de {name} los miembros de {target.name}:</p>
      <div className="list">
        {PARTS[kind].map((p) => (
          <label key={p.part} className="item" style={{ cursor: 'pointer' }}>
            <span className="grow item-title">{p.label}</span>
            <input type="checkbox" className="switch" checked={parts.includes(p.part)} onChange={(e) => setParts(e.target.checked ? [...parts, p.part] : parts.filter((x) => x !== p.part))} />
          </label>
        ))}
      </div>
      <p className="faint">Aunque no marques nada, verán su nombre y los eventos de {name} que se creen en {target.name} (por ejemplo, las extraescolares).</p>
      <div className="seg">
        <button type="button" className={!edit ? 'on' : ''} onClick={() => setEdit(false)}>Solo ver</button>
        <button type="button" className={edit ? 'on' : ''} onClick={() => setEdit(true)}>Puede editar</button>
      </div>
      <p className="faint">{edit ? 'Podrán apuntar tomas, dar la medicación, marcar cuidados… en lo que compartas.' : 'Lo verán, pero no podrán cambiar nada.'}</p>
      <button type="button" className="btn block" disabled={busy} onClick={() => save({ parts, edit })}>{current ? 'Guardar' : 'Compartir'}</button>
      {current && <button type="button" className="btn danger block" disabled={busy} onClick={() => save(null)}>Dejar de compartir</button>}
    </Sheet>
  );
}
