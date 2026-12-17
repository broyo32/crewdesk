import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { groupColor, useGroups } from '../lib/hooks';
import { useEventsOf } from '../lib/events';
import { CalendarView } from '../components/CalendarView';
import { BottomNav } from '../components/ui';
import { HOME_NAV } from './Home';

export function UnifiedCalendar() {
  const { groups, loading } = useGroups();
  const [filter, setFilter] = useState<string>('all');
  const ids = useMemo(() => groups.map((g) => g.id), [groups]);
  const { events } = useEventsOf(ids);
  const shown = filter === 'all' ? events : events.filter((e) => e.groupId === filter);
  const target = filter === 'all' ? groups : groups.filter((g) => g.id === filter);

  return (
    <>
      <main className="screen">
        <div className="topbar"><h1>Calendario</h1></div>
        {!loading && groups.length === 0 ? (
          <div className="card stack">
            <p>Primero crea un CrewDesk.</p>
            <Link to="/nuevo" className="btn">Crear CrewDesk</Link>
          </div>
        ) : (
          <>
            {groups.length > 1 && (
              <div className="chips">
                <button type="button" className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>Todos</button>
                {groups.map((g) => (
                  <button key={g.id} type="button" className={`chip ${filter === g.id ? 'on' : ''}`} onClick={() => setFilter(g.id)}>
                    <span className="dot" style={{ background: groupColor(groups, g.id) }} /> {g.name}
                  </button>
                ))}
              </div>
            )}
            <CalendarView groups={target} events={shown} fixedGroupId={filter === 'all' ? undefined : filter} />
          </>
        )}
      </main>
      <BottomNav items={HOME_NAV} />
    </>
  );
}
