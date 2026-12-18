import { useEffect, useState } from 'react';
import { signOut, updateProfile } from 'firebase/auth';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth, useGroups } from '../lib/hooks';
import { BottomNav, Icon, PageHeader, useToast } from '../components/ui';
import { HOME_NAV } from './Home';
import { enablePush, pushState, type PushState } from '../lib/push';
import { syncBirthday } from '../lib/birthdayEvents';
import { today } from '../lib/time';
import { COMING_SOON } from '../lib/comingSoon';

export function Profile() {
  const { user, profile } = useAuth();
  const { groups } = useGroups();
  const toast = useToast();
  const [name, setName] = useState(profile?.name ?? '');
  const [birthday, setBirthday] = useState(profile?.birthday ?? '');
  const [push, setPush] = useState<PushState | null>(null);

  useEffect(() => {
    pushState().then(setPush);
  }, []);

  useEffect(() => {
    if (profile) {
      setName((n) => n || profile.name);
      setBirthday((b) => b || profile.birthday || '');
    }
  }, [profile]);

  async function save() {
    const clean = name.trim();
    if (!clean) return;
    await setDoc(doc(db, 'users', user!.uid), { name: clean, birthday: birthday || null }, { merge: true });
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
          <BirthdayPicker value={birthday} onChange={setBirthday} />
          <span className="faint" style={{ fontWeight: 500 }}>Sale en el calendario de tus CrewDesks y en el resumen de las 9:00 de ese día. Los demás solo ven el día y el mes, no el año.</span>
        </label>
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

        {COMING_SOON.length > 0 && (
          <div className="stack">
            <h2>Próximamente</h2>
            {COMING_SOON.map((f) => (
              <div key={f.title} className="tile" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 26 }} aria-hidden>{f.emoji}</span>
                <div className="grow">
                  <b>{f.title}</b>
                  <p className="small muted">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        )}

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

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Day, month and year dropdowns: quicker than a calendar for dates decades ago. */
function BirthdayPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [y, setY] = useState(value.slice(0, 4));
  const [m, setM] = useState(value.slice(5, 7));
  const [d, setD] = useState(value.slice(8, 10));
  useEffect(() => {
    setY(value.slice(0, 4));
    setM(value.slice(5, 7));
    setD(value.slice(8, 10));
  }, [value]);
  const thisYear = Number(today().slice(0, 4));
  const years = Array.from({ length: 101 }, (_, i) => String(thisYear - i));
  const daysIn = y && m ? new Date(Number(y), Number(m), 0).getDate() : m ? new Date(2000, Number(m), 0).getDate() : 31;
  function change(ny: string, nm: string, nd: string) {
    const dd = nd && Number(nd) > (ny && nm ? new Date(Number(ny), Number(nm), 0).getDate() : 31) ? '' : nd;
    setY(ny); setM(nm); setD(dd);
    if (ny && nm && dd) onChange(`${ny}-${nm}-${dd}`);
    else if (!ny && !nm && !dd) onChange('');
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <div className="row" style={{ gap: 8 }}>
      <select className="input" aria-label="Día" value={d} onChange={(e) => change(y, m, e.target.value)} style={{ flex: '0 0 76px' }}>
        <option value="">Día</option>
        {Array.from({ length: daysIn }, (_, i) => <option key={i} value={pad(i + 1)}>{i + 1}</option>)}
      </select>
      <select className="input grow" aria-label="Mes" value={m} onChange={(e) => change(y, e.target.value, d)}>
        <option value="">Mes</option>
        {MONTHS.map((name, i) => <option key={name} value={pad(i + 1)}>{name}</option>)}
      </select>
      <select className="input" aria-label="Año" value={y} onChange={(e) => change(e.target.value, m, d)} style={{ flex: '0 0 96px' }}>
        <option value="">Año</option>
        {years.map((yy) => <option key={yy} value={yy}>{yy}</option>)}
      </select>
    </div>
  );
}
