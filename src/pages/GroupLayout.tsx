import { useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { useAuth, useGroup, useGroups } from '../lib/hooks';
import { navLayout, sectionsOf } from '../lib/nav';
import { BottomNav, Icon, Sheet, Spinner } from '../components/ui';

export function GroupLayout() {
  const { gid } = useParams();
  const { profile } = useAuth();
  const { loading } = useGroups();
  const group = useGroup(gid);
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  if (loading) return <Spinner />;
  if (!group) return <Navigate to="/" replace />;

  const settings = { to: `/g/${gid}/ajustes`, label: 'Ajustes', icon: 'settings' };
  const { bar, more } = navLayout(sectionsOf(group), profile?.navPins?.[group.id]);
  const inMore = [...more, settings].some((s) => pathname.startsWith(s.to));

  return (
    <>
      <Outlet context={group} />
      {more.length === 0 ? (
        <BottomNav items={[...bar, settings]} />
      ) : (
        <BottomNav items={bar} more={{ active: inMore, onClick: () => setOpen(true) }} />
      )}
      {open && (
        <Sheet title="Más" onClose={() => setOpen(false)}>
          <div className="list">
            {[...more, settings].map((s) => (
              <Link key={s.to} to={s.to} className="item" onClick={() => setOpen(false)} style={{ textDecoration: 'none' }}>
                <span className="icon-tile cyan"><Icon name={s.icon} size={20} /></span>
                <span className="grow item-title">{s.label}</span>
                <Icon name="chevron" size={18} />
              </Link>
            ))}
          </div>
          {more.length > 0 && <p className="faint">Puedes elegir qué secciones van en la barra en Ajustes.</p>}
        </Sheet>
      )}
    </>
  );
}
