import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useGroups } from '../lib/hooks';

interface Invite {
  groupId: string;
  groupName: string;
  emoji: string;
}

export function Join() {
  const { code } = useParams();
  const { user, profile } = useAuth();
  const { groups } = useGroups();
  const nav = useNavigate();
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'invites', code!))
      .then((s) => setInvite(s.exists() ? (s.data() as Invite) : null))
      .catch(() => setInvite(null));
  }, [code]);

  const already = invite && groups.some((g) => g.id === invite.groupId);

  useEffect(() => {
    if (!invite) return;
    return onSnapshot(doc(db, 'groups', invite.groupId, 'joinRequests', user!.uid), (s) => setSent(s.exists()), () => {});
  }, [invite, user]);

  useEffect(() => {
    if (already) nav(`/g/${invite!.groupId}`, { replace: true });
  }, [already, invite, nav]);

  async function request() {
    setBusy(true);
    await setDoc(doc(db, 'groups', invite!.groupId, 'joinRequests', user!.uid), { name: profile?.name || user!.email, createdAt: serverTimestamp() });
    setBusy(false);
  }

  return (
    <main className="screen no-nav" style={{ paddingTop: 'calc(64px + var(--safe-top))', alignItems: 'center', textAlign: 'center' }}>
      {invite === undefined ? (
        <p className="muted">Cargando invitación…</p>
      ) : invite === null ? (
        <>
          <h1>Invitación no válida</h1>
          <p className="muted">El enlace ha caducado o se ha cambiado. Pide uno nuevo.</p>
          <Link className="btn" to="/">Ir al inicio</Link>
        </>
      ) : (
        <>
          <span className="emoji-badge" style={{ width: 80, height: 80, fontSize: 42, borderRadius: 24 }}>{invite.emoji || '🏠'}</span>
          <h1>Te han invitado a «{invite.groupName}»</h1>
          {sent ? (
            <>
              <p className="muted">Solicitud enviada. En cuanto te acepten, aparecerá en tu inicio.</p>
              <Link className="btn secondary" to="/">Ir al inicio</Link>
            </>
          ) : (
            <>
              <p className="muted">Un administrador tendrá que aceptarte.</p>
              <button type="button" className="btn" disabled={busy} onClick={request}>Pedir unirme</button>
            </>
          )}
        </>
      )}
    </main>
  );
}
