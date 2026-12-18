import { useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { arrayRemove, arrayUnion, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useGroups, useLive } from '../lib/hooks';
import { approve, inviteLink, leave, regenerateInvite, reject } from '../lib/groups';
import { EmojiPicker, Icon, PageHeader, useToast } from '../components/ui';
import { AlsoOnHint, alsoOnIn, FamilyGuide } from '../components/FamilyGuide';
import { NAV_SLOTS, navLayout, sectionsOf } from '../lib/nav';
import { availableModules, MAX_MEMBERS, MODULE_LABEL, TYPE_LABEL, type Group, type ModuleId } from '../lib/types';

export function GroupSettings() {
  const group = useOutletContext<Group>();
  const { user, profile } = useAuth();
  const { groups } = useGroups();
  const uid = user!.uid;
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const isAdmin = group.adminIds.includes(uid);
  const [name, setName] = useState(group.name);
  const [emoji, setEmoji] = useState(group.emoji);
  const [picking, setPicking] = useState(false);
  const { data: requests } = useLive<{ id: string; name: string }>(isAdmin ? collection(db, 'groups', group.id, 'joinRequests') : null, [group.id, isAdmin]);
  const max = MAX_MEMBERS[group.type];
  const full = max !== undefined && group.memberIds.length >= max;
  const link = inviteLink(group.inviteCode);

  async function share() {
    const text = `Únete a «${group.name}» en CrewDesk`;
    if (navigator.share) {
      await navigator.share({ title: 'CrewDesk', text, url: link }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(link);
      toast({ text: 'Enlace copiado' });
    }
  }

  async function saveInfo() {
    await updateDoc(doc(db, 'groups', group.id), { name: name.trim() || group.name, emoji });
    toast({ text: 'Guardado' });
  }

  async function toggleModule(m: ModuleId, on: boolean) {
    const modules = on ? [...group.modules, m] : group.modules.filter((x) => x !== m);
    if (!modules.length) return;
    await updateDoc(doc(db, 'groups', group.id), { modules });
  }

  async function setAdmin(m: string, makeAdmin: boolean) {
    const who = group.memberNames?.[m] ?? 'Este miembro';
    if (makeAdmin) {
      await updateDoc(doc(db, 'groups', group.id), { adminIds: arrayUnion(m) });
      toast({ text: `${who} ya es admin` });
      return;
    }
    // Never strip the creator, and never leave the group without admins.
    if (m === group.createdBy || group.adminIds.length <= 1) return;
    const msg = m === uid
      ? '¿Dejar de ser admin? Ya no podrás gestionar este CrewDesk.'
      : `¿Quitar admin a ${who}?`;
    if (!confirm(msg)) return;
    await updateDoc(doc(db, 'groups', group.id), { adminIds: arrayRemove(m) });
    toast({ text: `${who} ya no es admin` });
  }

  async function doLeave() {
    if (!confirm(`¿Salir de «${group.name}»? Dejarás de ver su contenido.`)) return;
    await leave(group, uid);
    nav('/', { replace: true });
  }

  async function doDelete() {
    if (!confirm(`¿Eliminar «${group.name}» para todos?`)) return;
    if (prompt('Escribe ELIMINAR para confirmar') !== 'ELIMINAR') return;
    await deleteDoc(doc(db, 'invites', group.inviteCode)).catch(() => {});
    await deleteDoc(doc(db, 'groups', group.id));
    nav('/', { replace: true });
  }

  return (
    <main className="screen">
      <PageHeader title="Ajustes" sub={`${group.memberIds.length === 1 ? 'Solo tú' : `${group.memberIds.length} miembros`} · ${TYPE_LABEL[group.type]}`} back="/" backLabel={`${group.emoji} ${group.name}`} />

      {params.get('nuevo') && group.memberIds.length === 1 && (
        <div className="banner sage">
          <span style={{ fontSize: 24 }}>🎉</span>
          <div className="grow stack" style={{ gap: 4 }}>
            <b>¡Creado! Ahora invita a tu pareja</b>
            <p className="small muted">Mándale el enlace. Cuando lo abra y se registre, te llegará su solicitud aquí.</p>
          </div>
        </div>
      )}

      {isAdmin && requests.length > 0 && (
        <section className="stack">
          <h2>Solicitudes de entrada</h2>
          <div className="list">
            {requests.map((r) => (
              <div key={r.id} className="item">
                <span className="grow"><b>{r.name}</b> quiere unirse</span>
                <button type="button" className="btn small secondary" onClick={() => reject(group.id, r.id)}>Rechazar</button>
                <button
                  type="button"
                  className="btn small"
                  disabled={full}
                  onClick={async () => {
                    await approve(group, r.id, r.name);
                    toast({ text: `${r.name} ya está dentro` });
                  }}
                >
                  Aceptar
                </button>
              </div>
            ))}
          </div>
          {full && <p className="faint">Un CrewDesk de pareja admite como máximo 2 personas.</p>}
        </section>
      )}

      {!full && (
        <section className="stack">
          <h2>Invitar</h2>
          <div className="tile">
            <p className="small" style={{ fontFamily: 'ui-monospace, monospace', wordBreak: 'break-all' }}>{link}</p>
            <div className="row">
              <button type="button" className="btn grow" onClick={share}><Icon name="share" size={18} /> Compartir enlace</button>
              {isAdmin && (
                <button type="button" className="btn secondary" onClick={async () => { await regenerateInvite(group); toast({ text: 'Enlace nuevo creado; el anterior ya no sirve' }); }}>Regenerar</button>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="stack">
        <h2>Miembros</h2>
        <div className="list">
          {group.memberIds.map((m) => (
            <div key={m} className="item">
              <span className="grow">{group.memberNames?.[m] ?? 'Miembro'}{m === uid ? ' (tú)' : ''}</span>
              {group.adminIds.includes(m) && <span className="tag" style={{ background: 'var(--surface-2)' }}>Admin</span>}
              {isAdmin && !group.adminIds.includes(m) && (
                <button type="button" className="btn small secondary" onClick={() => setAdmin(m, true)}>Hacer admin</button>
              )}
              {isAdmin && group.adminIds.includes(m) && m !== group.createdBy && group.adminIds.length > 1 && (
                <button type="button" className="btn small secondary" onClick={() => setAdmin(m, false)}>Quitar admin</button>
              )}
            </div>
          ))}
        </div>
      </section>

      {isAdmin && (
        <section className="stack">
          <h2>Datos</h2>
          <div className="row">
            <button type="button" className="emoji-badge" style={{ width: 48, height: 48, cursor: 'pointer', border: '1px solid var(--line)' }} onClick={() => setPicking(true)} aria-label="Cambiar emoticono">{emoji || '🏠'}</button>
            <input className="input grow" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nombre" maxLength={40} />
            <button type="button" className="btn small" onClick={saveInfo}>Guardar</button>
          </div>
          <p className="faint">Tipo: {TYPE_LABEL[group.type]}</p>
          <div className="list">
            {availableModules(group.type).map((m) => (
              <label key={m} className="item" style={{ cursor: 'pointer' }}>
                <span className="grow">
                  <span className="item-title">{MODULE_LABEL[m]}</span>
                  {group.modules.includes(m) && <AlsoOnHint others={alsoOnIn(groups, m, group.id)} />}
                </span>
                <input type="checkbox" className="switch" checked={group.modules.includes(m)} onChange={(e) => toggleModule(m, e.target.checked)} />
              </label>
            ))}
          </div>
        </section>
      )}

      <NavPicker group={group} uid={uid} pins={profile?.navPins?.[group.id]} />

      {group.type === 'familia' && (
        <details className="guide-toggle">
          <summary>Cómo funciona un CrewDesk familiar</summary>
          <FamilyGuide title={false} />
        </details>
      )}

      <section className="stack">
        <button type="button" className="btn danger" onClick={doLeave}>Salir de este CrewDesk</button>
        {group.createdBy === uid && <button type="button" className="btn danger" onClick={doDelete}>Eliminar CrewDesk</button>}
      </section>

      {picking && <EmojiPicker value={emoji} onChange={setEmoji} onClose={() => setPicking(false)} />}
    </main>
  );
}

/** Which sections go in the bottom bar (per person). Only when they don't all fit. */
function NavPicker({ group, uid, pins }: { group: Group; uid: string; pins?: string[] }) {
  const sections = sectionsOf(group);
  if (sections.length <= NAV_SLOTS) return null;
  const { bar } = navLayout(sections, pins);
  const chosen = bar.map((s) => s.key as string);
  async function toggle(key: string, on: boolean) {
    const next = on ? [...chosen, key] : chosen.filter((k) => k !== key);
    await updateDoc(doc(db, 'users', uid), { [`navPins.${group.id}`]: next });
  }
  return (
    <section className="stack">
      <h2>Barra inferior</h2>
      <p className="faint">Elige hasta {NAV_SLOTS} secciones. El resto, y los ajustes, quedan en «Más». Solo cambia tu barra.</p>
      <div className="list">
        {sections.map((s) => {
          const on = chosen.includes(s.key);
          return (
            <label key={s.key} className="item" style={{ cursor: 'pointer' }}>
              <span className="icon-tile cyan"><Icon name={s.icon} size={20} /></span>
              <span className="grow item-title">{s.label}</span>
              <input type="checkbox" className="switch" checked={on} disabled={!on && chosen.length >= NAV_SLOTS} onChange={(e) => toggle(s.key, e.target.checked)} />
            </label>
          );
        })}
      </div>
    </section>
  );
}
