import { useOutletContext } from 'react-router-dom';
import { useEventsOf } from '../lib/events';
import { CalendarView } from '../components/CalendarView';
import type { Group } from '../lib/types';

export function CalendarPage() {
  const group = useOutletContext<Group>();
  const { events } = useEventsOf([group.id]);
  return (
    <main className="screen">
      <CalendarView groups={[group]} events={events} fixedGroupId={group.id} title="Calendario" back="/" backLabel={`${group.emoji} ${group.name}`} />
    </main>
  );
}
