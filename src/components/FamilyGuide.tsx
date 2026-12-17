// Help shown when creating a family CrewDesk, and a hint when a section is
// already switched on in another of your CrewDesks (to avoid duplicates).
import type { Group, ModuleId } from '../lib/types';

export function FamilyGuide({ title = true }: { title?: boolean }) {
  return (
    <div className="tile stack" style={{ gap: 10 }}>
      {title && <h2 style={{ fontSize: 17 }}>Cómo funciona un CrewDesk familiar</h2>}
      <ul className="guide">
        <li><b>Sin límite de personas:</b> padres, abuelos, la canguro… Les mandas el enlace de invitación y tú apruebas su entrada.</li>
        <li><b>Todo lo que pongáis aquí lo ven todos:</b> calendario, compra, fichas de los niños, medicación…</li>
        <li><b>Nada se copia:</b> cada cosa vive en un solo CrewDesk, y tu pantalla de inicio junta todos los tuyos.</li>
      </ul>
      <h2 style={{ fontSize: 15 }}>Consejos</h2>
      <ul className="guide">
        <li>Activa <b>Hijos</b> solo aquí y desactívalo en vuestro CrewDesk de pareja, para no tener dos fichas del mismo niño.</li>
        <li>Lo que sea solo de pareja (vuestros planes, la compra de casa) déjalo en el CrewDesk de pareja.</li>
        <li>Al crear un evento, usa <b>«Para»</b> si solo afecta a una persona: solo a ella le llega el aviso.</li>
      </ul>
    </div>
  );
}

/** Other CrewDesks of mine where this section is already on (the calendar never counts). */
export function alsoOnIn(groups: Group[], m: ModuleId, exceptId?: string): Group[] {
  if (m === 'calendar') return [];
  return groups.filter((g) => g.id !== exceptId && g.modules.includes(m));
}

export function AlsoOnHint({ others }: { others: Group[] }) {
  if (!others.length) return null;
  return (
    <span className="faint" style={{ display: 'block', color: 'var(--amber-text)' }}>
      Ya está activado en {others.map((g) => `${g.emoji} ${g.name}`).join(', ')}: serían datos separados.
    </span>
  );
}
