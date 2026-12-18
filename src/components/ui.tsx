import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';

// ---------- Icons (stroke, currentColor) ----------

const PATHS: Record<string, string> = {
  back: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  home: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z',
  calendar: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 3v4M16 3v4',
  cart: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6.2M9 20.5h.01M17 20.5h.01',
  baby: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM6 21a6 6 0 0 1 12 0M10 7.5h.01M14 7.5h.01',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',
  share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13',
  check: 'M5 12l5 5L20 7',
  heart: 'M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.8 4 7.2 4c2 0 3.4 1.1 4.8 2.9C13.4 5.1 14.8 4 16.8 4c3.4 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20z',
  dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  close: 'M6 6l12 12M18 6L6 18',
  chevron: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  pin: 'M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  paw: 'M12 12c-3 0-5.5 3.5-5.5 5.6 0 1.6 1.3 2.4 2.7 2.4 1.2 0 1.8-.6 2.8-.6s1.6.6 2.8.6c1.4 0 2.7-.8 2.7-2.4 0-2.1-2.5-5.6-5.5-5.6zM5.4 10.5a1.6 2 0 1 0 3.2 0 1.6 2 0 1 0-3.2 0M8.9 6a1.6 2 0 1 0 3.2 0 1.6 2 0 1 0-3.2 0M11.9 6a1.6 2 0 1 0 3.2 0 1.6 2 0 1 0-3.2 0M15.4 10.5a1.6 2 0 1 0 3.2 0 1.6 2 0 1 0-3.2 0',
};

export function Icon({ name, size = 22, stroke = 2 }: { name: keyof typeof PATHS | string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Big title + grey subtitle, optional back link above and action on the right. */
export function PageHeader({ title, sub, back, backLabel, action }: { title: ReactNode; sub?: ReactNode; back?: string; backLabel?: string; action?: ReactNode }) {
  return (
    <>
      {back && (
        <div className="crumb">
          <BackButton to={back} />
          {backLabel && <span className="label ellipsis">{backLabel}</span>}
        </div>
      )}
      <header className="page-head">
        <div className="titles">
          <h1 className="ellipsis">{title}</h1>
          {sub && <p className="sub">{sub}</p>}
        </div>
        {action}
      </header>
    </>
  );
}

/** Centered title with a round back button, for detail screens. */
export function DetailHeader({ title, back, action }: { title: ReactNode; back?: string; action?: ReactNode }) {
  return (
    <header className="detail-head">
      <BackButton to={back} />
      <h1 className="ellipsis">{title}</h1>
      <span style={{ display: 'flex', justifyContent: 'flex-end' }}>{action}</span>
    </header>
  );
}

export function AddButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className="round-add" aria-label={label} onClick={onClick}>
      <Icon name="plus" size={24} stroke={2.4} />
    </button>
  );
}

/** Progress ring. `value` 0–1. */
export function Ring({ value, size = 108, track = 'rgba(255,255,255,0.12)', color = 'var(--cyan)', children }: { value: number; size?: number; track?: string; color?: string; children?: ReactNode }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke={track} strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${Math.max(0.001, Math.min(1, value)) * c} ${c}`} />
      </svg>
      <div className="in">{children}</div>
    </div>
  );
}

export function BackButton({ to }: { to?: string }) {
  const nav = useNavigate();
  return (
    <button type="button" className="icon-btn" aria-label="Volver" onClick={() => (to ? nav(to) : nav(-1))}>
      <Icon name="back" />
    </button>
  );
}

// ---------- Sheet ----------

export function Sheet({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h3>{title}</h3>
          {actions}
          <button type="button" className="icon-btn plain" aria-label="Cerrar" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- Toast with undo ----------

interface ToastMsg {
  text: string;
  action?: { label: string; run: () => void };
}

const ToastCtx = createContext<(msg: ToastMsg) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((m: ToastMsg) => {
    window.clearTimeout(timer.current);
    setMsg(m);
    timer.current = window.setTimeout(() => setMsg(null), m.action ? 5000 : 2500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div className="toast" role="status">
          <span className="grow">{msg.text}</span>
          {msg.action && (
            <button
              type="button"
              onClick={() => {
                msg.action!.run();
                setMsg(null);
              }}
            >
              {msg.action.label}
            </button>
          )}
        </div>
      )}
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

// ---------- Emoji picker ----------

export const EMOJI_SETS: Record<string, string[]> = {
  Planes: ['🎉', '🍕', '🍽️', '☕', '🍻', '🎬', '🎂', '🎁', '✈️', '🏖️', '🏔️', '🚗', '🎤', '⚽', '🏃', '🧘'],
  Casa: ['🏠', '🧹', '🧺', '🛒', '🔧', '💡', '💶', '📦', '🗑️', '🪴', '🐾', '🐱', '🐶', '🚿', '🔑', '📮'],
  Salud: ['🩺', '💉', '💊', '🦷', '👶', '🍼', '🤰', '🧸', '🏥', '🩻', '❤️', '💞', '🌙', '⭐', '📚', '🎒'],
};

export const ALL_EMOJIS = Object.values(EMOJI_SETS).flat();

export function EmojiPicker({ value, onChange, onClose }: { value: string; onChange: (e: string) => void; onClose: () => void }) {
  const [custom, setCustom] = useState('');
  return (
    <Sheet title="Elige un emoticono" onClose={onClose}>
      {Object.entries(EMOJI_SETS).map(([name, list]) => (
        <div className="stack" key={name}>
          <h2>{name}</h2>
          <div className="emoji-grid">
            {list.map((e) => (
              <button
                type="button"
                key={e}
                className={e === value ? 'on' : ''}
                aria-label={e}
                onClick={() => {
                  onChange(e);
                  onClose();
                }}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ))}
      <label className="field">
        Otro (usa el teclado de emojis)
        <div className="row">
          <input className="input grow" value={custom} maxLength={8} onChange={(e) => setCustom(e.target.value)} placeholder="😀" />
          <button
            type="button"
            className="btn small"
            disabled={!custom.trim()}
            onClick={() => {
              onChange(custom.trim());
              onClose();
            }}
          >
            Usar
          </button>
        </div>
      </label>
      <button
        type="button"
        className="btn ghost"
        onClick={() => {
          onChange('');
          onClose();
        }}
      >
        Sin emoticono
      </button>
    </Sheet>
  );
}

// ---------- Bottom nav ----------

export function BottomNav({ items, more }: { items: { to: string; label: string; icon: string; end?: boolean }[]; more?: { active: boolean; onClick: () => void } }) {
  return (
    <nav className="bottom-nav" aria-label="Secciones">
      <div className="inner">
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} aria-label={it.label} className={({ isActive }) => (isActive && !more?.active ? 'active' : '')}>
            <Icon name={it.icon} />
            <span className="lbl">{it.label}</span>
          </NavLink>
        ))}
        {more && (
          <button type="button" aria-label="Más" aria-haspopup="dialog" className={more.active ? 'active' : ''} onClick={more.onClick}>
            <Icon name="more" stroke={3.2} />
            <span className="lbl">Más</span>
          </button>
        )}
      </div>
    </nav>
  );
}

export function Spinner() {
  return (
    <div className="splash">
      <img src="/brand-logo.png" alt="CrewDesk" width={96} style={{ width: 96, height: 'auto', opacity: 0.9 }} />
    </div>
  );
}
