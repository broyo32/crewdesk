import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { groupColor, useAuth, useGroups } from '../lib/hooks';
import { expand, REMIND_OPTIONS, type Occurrence } from '../lib/events';
import { addDays, addMonths, capitalize, longDay, parseDay, today, weekday, WEEKDAYS_SHORT, monthName, timeOf } from '../lib/time';
import { describe } from '../lib/recurrence';
import { EventForm, deleteOccurrence } from './EventForm';
import { AddButton, Icon, PageHeader, Sheet, useToast } from './ui';
import type { CalEvent, Group } from '../lib/types';
import { KidTag, useKidLooks } from '../lib/kidLooks';
import { soft } from '../lib/kidLook';

export type Scope = 'this' | 'following' | 'all';

export function CalendarView({ groups, events, fixedGroupId, title, back, backLabel, children }: { groups: Group[]; events: CalEvent[]; fixedGroupId?: string; title: string; back?: string; backLabel?: string; children?: React.ReactNode }) {
  const { user } = useAuth();
  const { groups: allGroups } = useGroups();
  const kids = useKidLooks();
  const [params, setParams] = useSearchParams();
  const t = today();
  const selected = params.get('dia') || t;
  const [month, setMonth] = useState(selected.slice(0, 7) + '-01');
  const [view, setView] = useState<'month' | 'agenda'>(params.get('vista') === 'proximos' ? 'agenda' : 'month');
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<Occurrence | null>(null);
  const [editing, setEditing] = useState<{ event: CalEvent; start: string; scope: Scope } | null>(null);

  const gridStart = addDays(month, -weekday(month));
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const occ = useMemo(() => expand(events, days[0], days[41]), [events, days[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const agenda = useMemo(() => (view === 'agenda' ? expand(events, t, addDays(t, 60)) : []), [events, view, t]);
  const ofDay = occ.filter((o) => o.day === selected);
  const { m, y } = parseDay(month);

  const weekStart = addDays(t, -weekday(t));
  const thisWeek = expand(events, weekStart, addDays(weekStart, 6)).length;
  const select = (d: string) => setParams((p) => { p.set('dia', d); return p; }, { replace: true });

  return (
    <>
      <PageHeader
        title={title}
        sub={thisWeek === 0 ? 'Nada esta semana' : thisWeek === 1 ? '1 evento esta semana' : `${thisWeek} eventos esta semana`}
        back={back}
        backLabel={backLabel}
        action={<AddButton label="Nuevo evento" onClick={() => setCreating(true)} />}
      />
      {children}
      <div className="seg">
        <button type="button" className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Mes</button>
        <button type="button" className={view === 'agenda' ? 'on' : ''} onClick={() => setView('agenda')}>Próximos</button>
      </div>

      {view === 'month' ? (
        <>
          <div className="tile" style={{ padding: 12 }}>
            <div className="row between" style={{ marginBottom: 6 }}>
              <button type="button" className="icon-btn plain" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}><Icon name="left" /></button>
              <b style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em' }}>{capitalize(monthName(m))} {y}</b>
              <button type="button" className="icon-btn plain" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}><Icon name="chevron" /></button>
            </div>
            <div className="month">
              {WEEKDAYS_SHORT.map((w) => <div key={w} className="wd">{w}</div>)}
              {days.map((d) => {
                // One dot per child with something that day (in their colour), then one per CrewDesk for the rest.
                const dots = [...new Set(occ.filter((o) => o.day === d).map((o) => (o.event.childId && kids[o.event.childId] ? kids[o.event.childId].color : groupColor(allGroups, o.event.groupId))))];
                const cls = [d.slice(0, 7) !== month.slice(0, 7) ? 'out' : '', d === t ? 'today' : '', d === selected ? 'sel' : ''].join(' ');
                return (
                  <button key={d} type="button" className={cls} onClick={() => select(d)} aria-label={longDay(d)} aria-pressed={d === selected}>
                    <span>{parseDay(d).d}</span>
                    <span className="dots">{dots.slice(0, 3).map((c) => <span key={c} className="dot" style={{ background: c }} />)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <section className="stack">
            <h2>{capitalize(longDay(selected))}</h2>
            {ofDay.length === 0 ? <p className="empty tile">Nada este día</p> : <OccList list={ofDay} groups={allGroups} onOpen={setOpen} />}
          </section>
        </>
      ) : (
        <AgendaList list={agenda} groups={allGroups} onOpen={setOpen} />
      )}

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
  const kids = useKidLooks();
  return (
    <div className="list">
      {list.map((o) => {
        const e = o.event;
        const kid = e.childId ? kids[e.childId] : undefined;
        return (
          <button key={e.id + o.start} type="button" className="event-row" onClick={() => onOpen(o)}>
            <span className={`em ${kid ? 'kid' : ''}`} style={kid ? ({ '--kid': kid.color, background: soft(kid.color) } as React.CSSProperties) : undefined}>
              {e.emoji || '📌'}
              {groups.length > 1 && <span className="gdot" style={{ background: groupColor(groups, e.groupId) }} />}
            </span>
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="item-title ellipsis">{e.title}</span>
              <span className="faint ellipsis" style={{ display: 'block' }}>
                {kid && <KidTag look={kid} />}
                {[e.location, groups.length > 1 ? groups.find((g) => g.id === e.groupId)?.name : null].filter(Boolean).join(' · ') || (e.endTime ? `Hasta las ${e.endTime}` : e.allDay ? 'Todo el día' : '')}
              </span>
            </span>
            <span className="right">
              <span className="time">{e.allDay ? 'Día' : timeOf(o.start)}</span>
              {e.recurrence ? <span className="pill cyan">Se repite</span> : e.remindMinutes !== null ? <span className="pill grey">Aviso</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function AgendaList({ list, groups, onOpen }: { list: Occurrence[]; groups: Group[]; onOpen: (o: Occurrence) => void }) {
  if (!list.length) return <p className="empty tile">Nada en los próximos dos meses</p>;
  const byDay = list.reduce<Record<string, Occurrence[]>>((acc, o) => ((acc[o.day] ||= []).push(o), acc), {});
  return (
    <>
      {Object.entries(byDay).map(([d, items]) => (
        <section key={d} className="stack">
          <h2>{capitalize(longDay(d))}</h2>
          <OccList list={items} groups={groups} onOpen={onOpen} />
        </section>
      ))}
    </>
  );
}

export function EventDetail({ occ, group, onClose, onEdit }: { occ: Occurrence; group?: Group; onClose: () => void; onEdit: (s: Scope) => void }) {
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
        {!ev.virtual && <p className="row muted"><Icon name="bell" size={16} /> {remind}</p>}
        {ev.forUids?.length ? <p className="muted">Para: {ev.forUids.map((u) => group?.memberNames?.[u] ?? 'Miembro').join(', ')}</p> : null}
        {group && <p className="muted">{group.emoji} {group.name}{ev.createdBy ? ` · creado por ${group.memberNames?.[ev.createdBy] ?? 'alguien'}` : ''}</p>}
        {ev.note && <p style={{ whiteSpace: 'pre-wrap' }}>{ev.note}</p>}
      </div>

      {ev.virtual?.kind === 'members' ? (
        <p className="faint">Sale del cumpleaños que cada uno pone en su Perfil.</p>
      ) : ev.virtual ? (
        <>
          <p className="faint">Sale solo a partir de la fecha de nacimiento de su ficha. Para cambiarla, edita la ficha.</p>
          <Link to={`/g/${ev.groupId}/${ev.virtual.kind === 'children' ? 'hijos' : 'mascotas'}/${ev.childId ?? ev.petId}${ev.virtual.home !== ev.groupId ? `?casa=${ev.virtual.home}` : ''}`} className="btn secondary block" onClick={onClose}>Ver ficha</Link>
        </>
      ) : ask ? (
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
