// "Horario": a child's week, Monday to Sunday, with their activities.
import { useMemo, useState } from 'react';
import { useAuth, useGroups } from '../lib/hooks';
import { expand, useEventsOf, type Occurrence } from '../lib/events';
import { addDays, parseDay, today, weekday, WEEKDAYS_SHORT, timeOf, shortDay } from '../lib/time';
import { soft, type KidLook } from '../lib/kidLook';
import { EventDetail, type Scope } from './CalendarView';
import { EventForm } from './EventForm';
import { Icon } from './ui';
import type { CalEvent } from '../lib/types';

export function WeekSchedule({ childId, look, visibleIn, defaultGid }: { childId: string; look: KidLook; visibleIn: string[]; defaultGid: string }) {
  const { user } = useAuth();
  const { groups } = useGroups();
  const ids = useMemo(() => groups.map((g) => g.id), [groups]);
  const { events } = useEventsOf(ids);
  const t = today();
  const [offset, setOffset] = useState(0);
  const monday = addDays(t, -weekday(t) + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const occ = expand(events.filter((e) => e.childId === childId), monday, addDays(monday, 6));
  const choices = groups.filter((g) => visibleIn.includes(g.id));
  const [open, setOpen] = useState<Occurrence | null>(null);
  const [editing, setEditing] = useState<{ event: CalEvent; start: string; scope: Scope } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const label = offset === 0 ? 'Esta semana' : offset === 1 ? 'La semana que viene' : offset === -1 ? 'La semana pasada' : `Semana del ${shortDay(monday)}`;
  const busy = new Set(occ.map((o) => o.day)).size;

  return (
    <section className="stack">
      <div className="row between">
        <button type="button" className="icon-btn plain" aria-label="Semana anterior" onClick={() => setOffset(offset - 1)}><Icon name="left" /></button>
        <span style={{ textAlign: 'center' }}>
          <b style={{ display: 'block' }}>{label}</b>
          <span className="faint">{occ.length ? `${occ.length} ${occ.length === 1 ? 'actividad' : 'actividades'} en ${busy} ${busy === 1 ? 'día' : 'días'}` : 'Semana libre'}</span>
        </span>
        <button type="button" className="icon-btn plain" aria-label="Semana siguiente" onClick={() => setOffset(offset + 1)}><Icon name="chevron" /></button>
      </div>
      <div className="list">
        {days.map((d, i) => {
          const items = occ.filter((o) => o.day === d);
          return (
            <div key={d} className={`week-day ${d === t ? 'today' : ''}`}>
              <span className="wd">{WEEKDAYS_SHORT[i]}<b>{parseDay(d).d}</b></span>
              <span className="acts">
                {items.length === 0 ? (
                  <button type="button" className="act" style={{ background: 'none', color: 'var(--ink-3)', fontSize: 13, fontWeight: 600, minHeight: 40 }} onClick={() => choices.length && setAdding(d)}>{d < t ? '—' : 'Libre'}</button>
                ) : (
                  items.map((o) => (
                    <button key={o.event.id + o.start} type="button" className="act" style={{ background: soft(look.color, 0.14), opacity: d < t ? 0.6 : 1 }} onClick={() => setOpen(o)}>
                      <span style={{ fontSize: 18 }}>{o.event.emoji || look.emoji}</span>
                      <span className="grow" style={{ minWidth: 0 }}>
                        <b className="ellipsis" style={{ display: 'block', fontSize: 14 }}>{o.event.title}</b>
                        {o.event.location && <span className="faint ellipsis" style={{ display: 'block' }}>{o.event.location}</span>}
                      </span>
                      <span className="t" style={{ color: look.color }}>{o.event.allDay ? 'Día' : `${timeOf(o.start)}${o.event.endTime ? `–${o.event.endTime}` : ''}`}</span>
                    </button>
                  ))
                )}
              </span>
            </div>
          );
        })}
      </div>
      {choices.length > 0 && <button type="button" className="btn secondary block" onClick={() => setAdding(offset === 0 ? t : monday)}><Icon name="plus" size={18} /> Añadir actividad</button>}
      <p className="faint">Para una extraescolar, elige «Se repite» cada semana y los días que toca.</p>
      {open && (
        <EventDetail
          occ={open}
          group={groups.find((g) => g.id === open.event.groupId)}
          onClose={() => setOpen(null)}
          onEdit={(scope) => { setEditing({ event: open.event, start: open.start, scope }); setOpen(null); }}
        />
      )}
      {editing && <EventForm groups={groups} uid={user!.uid} day={editing.start.slice(0, 10)} editing={editing} onClose={() => setEditing(null)} />}
      {adding && <EventForm groups={choices} uid={user!.uid} groupId={choices.some((g) => g.id === defaultGid) ? defaultGid : choices[0]?.id} day={adding} childId={childId} onClose={() => setAdding(null)} />}
    </section>
  );
}
