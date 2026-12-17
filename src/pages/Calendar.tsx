import { useOutletContext } from 'react-router-dom';
import { useEventsOf } from '../lib/events';
import { CalendarView } from '../components/CalendarView';
import { BackButton } from '../components/ui';
import type { Group } from '../lib/types';

export function CalendarPage() {
  const group = useOutletContext<Group>();
  const { events } = useEventsOf([group.id]);
  return (
    <main className="screen">
      <div className="topbar">
        <BackButton to="/" />
        <h1 className="ellipsis">{group.emoji} {group.name}</h1>
      </div>
      <CalendarView groups={[group]} events={events} fixedGroupId={group.id} />
    </main>
  );
}
