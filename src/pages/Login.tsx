import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithRedirect,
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
  'auth/operation-not-allowed': 'El acceso con Google aún no está activado.',
  'auth/unauthorized-domain': 'El acceso con Google no está permitido en esta dirección.',
};

const errorText = (err: unknown) => ERRORS[(err as { code?: string }).code ?? ''] ?? 'No se ha podido. Inténtalo de nuevo.';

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

  // Back from Google: the session is picked up by onAuthStateChanged; here we
  // only surface an error if the sign-in failed.
  useEffect(() => {
    getRedirectResult(auth).catch((err) => setError(errorText(err)));
  }, []);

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
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  // Redirect (not popup): popups don't come back in the iPhone home-screen app.
  async function google() {
    setError('');
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithRedirect(auth, provider);
    } catch (err) {
      setError(errorText(err));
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

      <div className="stack" style={{ gap: 10 }}>
        <button type="button" className="btn block secondary google-btn" disabled={busy} onClick={google}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
            <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.2z" />
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
          </svg>
          Continuar con Google
        </button>
        <p className="muted small center">o con tu email</p>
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
