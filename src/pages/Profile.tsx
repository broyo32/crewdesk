import { useEffect, useState } from 'react';
import { signOut, updateProfile } from 'firebase/auth';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { GROUP_COLORS, useAuth, useGroups } from '../lib/hooks';
import { BottomNav, Icon, PageHeader, useToast } from '../components/ui';
import { HOME_NAV } from './Home';
import { enablePush, pushState, type PushState } from '../lib/push';
import { syncBirthday } from '../lib/birthdayEvents';
import { today } from '../lib/time';

export function Profile() {
  const { user, profile } = useAuth();
  const { groups } = useGroups();
  const toast = useToast();
  const [name, setName] = useState(profile?.name ?? '');
  const [color, setColor] = useState(profile?.color ?? GROUP_COLORS[1]);
  const [birthday, setBirthday] = useState(profile?.birthday ?? '');
  const [push, setPush] = useState<PushState | null>(null);

  useEffect(() => {
    pushState().then(setPush);
  }, []);

  useEffect(() => {
    if (profile) {
      setName((n) => n || profile.name);
      setColor(profile.color);
      setBirthday((b) => b || profile.birthday || '');
    }
  }, [profile]);

  async function save() {
    const clean = name.trim();
    if (!clean) return;
    await setDoc(doc(db, 'users', user!.uid), { name: clean, color, birthday: birthday || null }, { merge: true });
    await updateProfile(user!, { displayName: clean });
    await Promise.all(groups.map((g) => updateDoc(doc(db, 'groups', g.id), { [`memberNames.${user!.uid}`]: clean }).catch(() => {})));
    await syncBirthday(groups, user!.uid, birthday || null);
    toast({ text: 'Perfil guardado' });
  }

  const pushText: Record<PushState, string> = {
    granted: 'Activados en este dispositivo',
    default: 'Desactivados',
    denied: 'Bloqueados. Actívalos en los ajustes del móvil.',
    unsupported: 'Este navegador no admite avisos',
    'needs-install': 'Primero añade la app a la pantalla de inicio',
  };

  return (
    <>
      <main className="screen">
        <PageHeader title="Perfil" sub={user?.email ?? ''} />
        <label className="field">
          Nombre
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} />
        </label>
        <label className="field">
          Tu cumpleaños
          <input className="input" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} max={today()} />
          <span className="faint" style={{ fontWeight: 500 }}>Sale en el calendario de tus CrewDesks y en el resumen de las 9:00 de ese día. Los demás solo ven el día y el mes, no el año.</span>
        </label>
        <div className="stack">
          <h2>Tu color</h2>
          <div className="row wrap">
            {GROUP_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => setColor(c)} style={{ width: 44, height: 44, borderRadius: '50%', background: c, border: color === c ? '3px solid var(--ink)' : '3px solid transparent', cursor: 'pointer' }} />
            ))}
          </div>
        </div>
        <button type="button" className="btn" onClick={save}>Guardar</button>

        <div className="stack">
          <h2>Avisos</h2>
          <div className="tile" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Icon name="bell" />
            <div className="grow">
              <b>Notificaciones</b>
              <p className="small muted">{push ? pushText[push] : '…'}</p>
            </div>
            {push === 'default' && <button type="button" className="btn small" onClick={async () => setPush(await enablePush(user!.uid))}>Activar</button>}
          </div>
        </div>

        <div className="stack">
          <h2>Cuenta</h2>
          <p className="faint">{user?.email}</p>
          <button type="button" className="btn danger" onClick={() => signOut(auth)}>Cerrar sesión</button>
        </div>
      </main>
      <BottomNav items={HOME_NAV} />
    </>
  );
}
