import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useGroups } from '../lib/hooks';
import { createGroup } from '../lib/groups';
import { BackButton, EmojiPicker, Icon, Sheet } from '../components/ui';
import { AlsoOnHint, alsoOnIn, FamilyGuide } from '../components/FamilyGuide';
import { availableModules, MODULE_LABEL, modulesFor, TYPE_LABEL, type GroupType, type ModuleId } from '../lib/types';

export function CreateGroup() {
  const { user, profile } = useAuth();
  const { groups } = useGroups();
  const nav = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [description, setDescription] = useState('');
  const [home, setHome] = useState(false);
  const [couple, setCouple] = useState(true);
  const [family, setFamily] = useState(false);
  const [moreAdults, setMoreAdults] = useState<boolean | null>(null);
  const [type, setType] = useState<GroupType>('pareja');
  const [modules, setModules] = useState<ModuleId[]>(modulesFor('pareja'));
  const [picking, setPicking] = useState(false);
  const [warn, setWarn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const both = home && couple;
  const canNext = name.trim() && (family || home || couple) && (!both || moreAdults !== null);

  function next() {
    if (both && moreAdults) {
      setWarn(true);
      return;
    }
    const t: GroupType = family ? 'familia' : both ? 'pareja_casa' : home ? 'piso' : 'pareja';
    goStep2(t);
  }

  function goStep2(t: GroupType) {
    if (!emoji) setEmoji({ pareja: '💞', pareja_casa: '🏡', piso: '🏠', arriesgo: '🏠', familia: '👨‍👩‍👧' }[t]);
    setType(t);
    setModules(modulesFor(t));
    setStep(2);
  }

  async function create(t: GroupType, mods: ModuleId[]) {
    setBusy(true);
    setError('');
    try {
      const id = await createGroup({ uid: user!.uid, userName: profile?.name || 'Yo', name, emoji: emoji || '💞', description, type: t, modules: mods });
      nav(`/g/${id}/ajustes?nuevo=1`, { replace: true });
    } catch (e) {
      console.error(e);
      setError('No se ha podido crear. Revisa tu conexión.');
      setBusy(false);
    }
  }

  async function createSeparate() {
    setBusy(true);
    try {
      await createGroup({ uid: user!.uid, userName: profile?.name || 'Yo', name: `${name.trim()} (piso)`, emoji: '🏠', description: '', type: 'piso' });
      const id = await createGroup({ uid: user!.uid, userName: profile?.name || 'Yo', name: 'Nosotros', emoji: '💞', description: '', type: 'pareja' });
      nav(`/g/${id}/ajustes?nuevo=1`, { replace: true });
    } catch {
      setError('No se ha podido crear. Revisa tu conexión.');
      setBusy(false);
    }
  }

  const toggle = (setter: (v: boolean) => void, value: boolean, isFamily = false) => {
    if (isFamily) {
      setFamily(!value);
      if (!value) {
        setHome(false);
        setCouple(false);
      }
    } else {
      setter(!value);
      setFamily(false);
    }
    setMoreAdults(null);
  };

  return (
    <main className="screen no-nav">
      <header className="detail-head">
        {step === 1 ? <BackButton to="/" /> : <button type="button" className="icon-btn" aria-label="Atrás" onClick={() => setStep(1)}><Icon name="back" /></button>}
        <h1>Nuevo CrewDesk</h1>
        <span className="pill grey" style={{ justifySelf: 'end' }}>{step}/2</span>
      </header>

      {step === 1 ? (
        <>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <button type="button" className="emoji-badge" style={{ width: 56, height: 56, fontSize: 28, border: '1px dashed var(--line)', cursor: 'pointer' }} aria-label="Elegir emoticono" onClick={() => setPicking(true)}>{emoji || '＋'}</button>
            <label className="field grow">
              Nombre
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Nosotros" maxLength={40} />
            </label>
          </div>
          <label className="field">
            Descripción (opcional)
            <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={120} />
          </label>

          <div className="stack">
            <h2>¿Qué compartís?</h2>
            <Option on={couple} onClick={() => toggle(setCouple, couple)} title="Vida en pareja" text="Calendario, compra, planes y bebé. Máximo 2 personas." />
            <Option on={home} onClick={() => toggle(setHome, home)} title="Vivienda" text="Para un piso compartido." />
            <Option on={family} onClick={() => toggle(setFamily, family, true)} title="Familia" text="Ideal para abuelos, padres separados… Para cuidar juntos de los niños." />
          </div>

          {family && <FamilyGuide />}

          {both && (
            <div className="stack">
              <h2>¿Compartís vivienda con algún adulto más?</h2>
              <div className="seg">
                <button type="button" className={moreAdults === true ? 'on' : ''} onClick={() => setMoreAdults(true)}>Sí</button>
                <button type="button" className={moreAdults === false ? 'on' : ''} onClick={() => setMoreAdults(false)}>No, solo nosotros</button>
              </div>
            </div>
          )}

          <button type="button" className="btn block" disabled={!canNext} onClick={next}>Siguiente</button>
        </>
      ) : (
        <>
          <p className="muted">{emoji} {name} · {TYPE_LABEL[type]}. Podrás cambiarlo después.</p>
          <div className="stack">
            <h2>Módulos</h2>
            <div className="list">
              {availableModules(type).map((m) => (
                <label key={m} className="item" style={{ cursor: 'pointer' }}>
                  <span className="grow">
                    <span className="item-title">{MODULE_LABEL[m]}</span>
                    {modules.includes(m) && <AlsoOnHint others={alsoOnIn(groups, m)} />}
                  </span>
                  <input
                    type="checkbox"
                    className="switch"
                    checked={modules.includes(m)}
                    onChange={(e) => setModules(e.target.checked ? [...modules, m] : modules.filter((x) => x !== m))}
                  />
                </label>
              ))}
            </div>
            <p className="faint">Más módulos (tareas, gastos, regalos…) llegarán en próximas versiones.</p>
          </div>
          {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
          <button type="button" className="btn block" disabled={busy || modules.length === 0} onClick={() => create(type, modules)}>Crear CrewDesk</button>
        </>
      )}

      {picking && <EmojiPicker value={emoji} onChange={setEmoji} onClose={() => setPicking(false)} />}
      {warn && (
        <Sheet title="Ojo, que os pillan 👀" onClose={() => setWarn(false)}>
          <p style={{ fontSize: 17, lineHeight: 1.5 }}>
            ¿De verdad quieres que tu compañero de piso vea vuestros planes románticos? Mejor crea dos CrewDesks: uno para el piso y otro solo para vosotros.
          </p>
          <button type="button" className="btn block" disabled={busy} onClick={createSeparate}>Crear por separado</button>
          <button
            type="button"
            className="btn secondary block"
            onClick={() => {
              setWarn(false);
              goStep2('arriesgo');
            }}
          >
            Me arriesgo
          </button>
          <p className="faint center">«Me arriesgo» crea un solo CrewDesk para todos, sin límite de personas y sin el módulo de hijos.</p>
        </Sheet>
      )}
    </main>
  );
}

function Option({ on, onClick, title, text }: { on: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tile"
      aria-pressed={on}
      style={{ flexDirection: 'row', gap: 14, alignItems: 'center', textAlign: 'left', cursor: 'pointer', outline: on ? '2px solid var(--navy)' : 'none', background: on ? 'var(--cyan-soft)' : 'var(--tile)' }}
    >
      <span style={{ width: 24, height: 24, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', background: on ? 'var(--navy)' : 'transparent', border: on ? 0 : '2px solid var(--ink-3)', color: '#fff' }}>
        {on && <Icon name="check" size={16} stroke={3} />}
      </span>
      <span className="grow">
        <b style={{ display: 'block' }}>{title}</b>
        <span className="small muted">{text}</span>
      </span>
    </button>
  );
}
