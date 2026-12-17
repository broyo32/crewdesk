import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { groupColor, useAuth, useGroups } from '../lib/hooks';
import { expand, REMIND_OPTIONS, type Occurrence } from '../lib/events';
import { addDays, addMonths, capitalize, longDay, parseDay, today, weekday, WEEKDAYS_SHORT, monthName, timeOf } from '../lib/time';
import { describe } from '../lib/recurrence';
import { EventForm, deleteOccurrence } from './EventForm';
import { Icon, Sheet, useToast } from './ui';
import type { CalEvent, Group } from '../lib/types';

type Scope = 'this' | 'following' | 'all';

export function CalendarView({ groups, events, fixedGroupId }: { groups: Group[]; events: CalEvent[]; fixedGroupId?: string }) {
  const { user } = useAuth();
  const { groups: allGroups } = useGroups();
  const [params, setParams] = useSearchParams();
  const t = today();
  const selected = params.get('dia') || t;
  const [month, setMonth] = useState(selected.slice(0, 7) + '-01');
  const [view, setView] = useState<'month' | 'agenda'>('month');
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<Occurrence | null>(null);
  const [editing, setEditing] = useState<{ event: CalEvent; start: string; scope: Scope } | null>(null);

  const gridStart = addDays(month, -weekday(month));
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const occ = useMemo(() => expand(events, days[0], days[41]), [events, days[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const agenda = useMemo(() => (view === 'agenda' ? expand(events, t, addDays(t, 60)) : []), [events, view, t]);
  const ofDay = occ.filter((o) => o.day === selected);
  const { m, y } = parseDay(month);

  const select = (d: string) => setParams((p) => { p.set('dia', d); return p; }, { replace: true });

  return (
    <>
      <div className="seg">
        <button type="button" className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Mes</button>
        <button type="button" className={view === 'agenda' ? 'on' : ''} onClick={() => setView('agenda')}>Próximos</button>
      </div>

      {view === 'month' ? (
        <>
          <div className="card" style={{ padding: 10 }}>
            <div className="row between" style={{ marginBottom: 6 }}>
              <button type="button" className="icon-btn plain" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}><Icon name="left" /></button>
              <b style={{ fontFamily: 'var(--display)', fontSize: 18, textTransform: 'capitalize' }}>{monthName(m)} {y}</b>
              <button type="button" className="icon-btn plain" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}><Icon name="chevron" /></button>
            </div>
            <div className="month">
              {WEEKDAYS_SHORT.map((w) => <div key={w} className="wd">{w}</div>)}
              {days.map((d) => {
                const dots = [...new Set(occ.filter((o) => o.day === d).map((o) => o.event.groupId))];
                const cls = [d.slice(0, 7) !== month.slice(0, 7) ? 'out' : '', d === t ? 'today' : '', d === selected ? 'sel' : ''].join(' ');
                return (
                  <button key={d} type="button" className={cls} onClick={() => select(d)} aria-label={longDay(d)} aria-pressed={d === selected}>
                    <span>{parseDay(d).d}</span>
                    <span className="dots">{dots.slice(0, 3).map((g) => <span key={g} className="dot" style={{ background: groupColor(allGroups, g) }} />)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <section className="stack">
            <h2 style={{ textTransform: 'none', fontSize: 15, color: 'var(--ink)', letterSpacing: 0 }}>{capitalize(longDay(selected))}</h2>
            {ofDay.length === 0 ? <p className="empty card flat">Nada este día</p> : <OccList list={ofDay} groups={allGroups} onOpen={setOpen} />}
          </section>
        </>
      ) : (
        <AgendaList list={agenda} groups={allGroups} onOpen={setOpen} />
      )}

      <button type="button" className="fab" onClick={() => setCreating(true)}><Icon name="plus" /> Evento</button>

      {creating && <EventForm groups={groups} uid={user!.uid} groupId={fixedGroupId} day={selected} onClose={() => setCreating(false)} />}
      {editing && <EventForm groups={allGroups} uid={user!.uid} day={selected} editing={editing} onClose={() => setEditing(null)} />}
      {open && (
        <EventDetail
          occ={open}
          group={allGroups.find((g) => g.id === open.event.groupId)}
          onClose={() => setOpen(null)}
          onEdit={(scope) => {
            setEditing({ event: open.event, start: open.start, scope });
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

function OccList({ list, groups, onOpen }: { list: Occurrence[]; groups: Group[]; onOpen: (o: Occurrence) => void }) {
  return (
    <div className="list">
      {list.map((o) => (
        <button key={o.event.id + o.start} type="button" className="event-row" onClick={() => onOpen(o)}>
          <span className="bar" style={{ background: groupColor(groups, o.event.groupId) }} />
          <span className="em" aria-hidden="true">{o.event.emoji || '•'}</span>
          <span className="grow" style={{ minWidth: 0 }}>
            <b className="ellipsis" style={{ display: 'block' }}>{o.event.title}</b>
            <span className="faint">
              {o.event.allDay ? 'Todo el día' : `${timeOf(o.start)}${o.event.endTime ? `–${o.event.endTime}` : ''}`}
              {o.event.recurrence ? ' · ↻' : ''}
              {groups.length > 1 ? ` · ${groups.find((g) => g.id === o.event.groupId)?.name ?? ''}` : ''}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function AgendaList({ list, groups, onOpen }: { list: Occurrence[]; groups: Group[]; onOpen: (o: Occurrence) => void }) {
  if (!list.length) return <p className="empty card flat">Nada en los próximos dos meses</p>;
  const byDay = list.reduce<Record<string, Occurrence[]>>((acc, o) => ((acc[o.day] ||= []).push(o), acc), {});
  return (
    <>
      {Object.entries(byDay).map(([d, items]) => (
        <section key={d} className="stack">
          <h2 style={{ textTransform: 'none', fontSize: 15, color: 'var(--ink)', letterSpacing: 0 }}>{capitalize(longDay(d))}</h2>
          <OccList list={items} groups={groups} onOpen={onOpen} />
        </section>
      ))}
    </>
  );
}

function EventDetail({ occ, group, onClose, onEdit }: { occ: Occurrence; group?: Group; onClose: () => void; onEdit: (s: Scope) => void }) {
  const toast = useToast();
  const ev = occ.event;
  const [ask, setAsk] = useState<'edit' | 'delete' | null>(null);
  const remind = REMIND_OPTIONS.find((o) => o.value === ev.remindMinutes)?.label ?? `${ev.remindMinutes} min antes`;

  async function del(scope: Scope) {
    await deleteOccurrence(ev, occ.start, scope);
    toast({ text: 'Evento eliminado' });
    onClose();
  }

  return (
    <Sheet title={`${ev.emoji ? ev.emoji + ' ' : ''}${ev.title}`} onClose={onClose}>
      <div className="stack small">
        <p><b>{longDay(occ.day)}</b>{ev.allDay ? ' · todo el día' : ` · ${timeOf(occ.start)}${ev.endTime ? `–${ev.endTime}` : ''}`}</p>
        {ev.recurrence && <p className="row muted"><Icon name="repeat" size={16} /> {describe(ev.recurrence, ev.start)}</p>}
        {ev.location && <p className="row muted"><Icon name="pin" size={16} /> {ev.location}</p>}
        <p className="row muted"><Icon name="bell" size={16} /> {remind}</p>
        {ev.forUids?.length ? <p className="muted">Para: {ev.forUids.map((u) => group?.memberNames?.[u] ?? 'Miembro').join(', ')}</p> : null}
        {group && <p className="muted">{group.emoji} {group.name}{ev.createdBy ? ` · creado por ${group.memberNames?.[ev.createdBy] ?? 'alguien'}` : ''}</p>}
        {ev.note && <p style={{ whiteSpace: 'pre-wrap' }}>{ev.note}</p>}
      </div>

      {ask ? (
        <div className="stack">
          <h2>{ask === 'edit' ? '¿Qué quieres cambiar?' : '¿Qué quieres eliminar?'}</h2>
          {(['this', 'following', 'all'] as Scope[]).map((s) => (
            <button key={s} type="button" className={`btn ${ask === 'delete' ? 'danger' : 'secondary'} block`} onClick={() => (ask === 'edit' ? onEdit(s) : del(s))}>
              {{ this: 'Solo este día', following: 'Este y los siguientes', all: 'Toda la serie' }[s]}
            </button>
          ))}
        </div>
      ) : (
        <div className="row">
          <button type="button" className="btn secondary grow" onClick={() => (ev.recurrence ? setAsk('edit') : onEdit('all'))}><Icon name="edit" size={18} /> Editar</button>
          <button type="button" className="btn danger grow" onClick={() => (ev.recurrence ? setAsk('delete') : del('all'))}><Icon name="trash" size={18} /> Eliminar</button>
        </div>
      )}
    </Sheet>
  );
}
