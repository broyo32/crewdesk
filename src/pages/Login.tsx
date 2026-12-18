import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../lib/hooks';

const ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Email o contraseña incorrectos.',
  'auth/invalid-email': 'Ese email no parece válido.',
  'auth/email-already-in-use': 'Ya hay una cuenta con ese email. Entra en lugar de registrarte.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento y vuelve a probar.',
  'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
};

export function Login() {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to={params.get('next') || '/'} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await setDoc(doc(db, 'users', cred.user.uid), { name: name.trim(), color: '#D95A3C', createdAt: serverTimestamp() });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      setError(ERRORS[code] ?? 'No se ha podido. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!email.trim()) {
      setError('Escribe tu email y vuelve a pulsar.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('Te hemos enviado un email para cambiar la contraseña.');
      setError('');
    } catch {
      setError('No se ha podido enviar el email.');
    }
  }

  return (
    <main className="screen no-nav" style={{ paddingTop: 'calc(48px + var(--safe-top))', gap: 24 }}>
      <div className="stack" style={{ alignItems: 'center', gap: 12 }}>
        <img src="/brand-logo.png" alt="" width={150} height={86} style={{ width: 150, height: 'auto' }} />
        <h1 style={{ fontSize: 36 }}>CrewDesk</h1>
        <p className="muted center">Calendario, compra e hijos. Compartidos y sin dramas.</p>
      </div>

      <div className="seg" role="tablist">
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Entrar</button>
        <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Crear cuenta</button>
      </div>

      <form className="stack" style={{ gap: 14 }} onSubmit={submit}>
        {mode === 'signup' && (
          <label className="field">
            Tu nombre
            <input className="input" required autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Cómo te verá tu pareja/compañero" />
          </label>
        )}
        <label className="field">
          Email
          <input className="input" type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          Contraseña
          <input
            className="input"
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p role="alert" style={{ color: 'var(--danger)' }} className="small">{error}</p>}
        {info && <p className="small" style={{ color: 'var(--sage)' }}>{info}</p>}
        <button className="btn block" disabled={busy}>{mode === 'signup' ? 'Crear cuenta' : 'Entrar'}</button>
        {mode === 'login' && (
          <button type="button" className="btn ghost small" onClick={reset}>He olvidado mi contraseña</button>
        )}
      </form>
    </main>
  );
}
