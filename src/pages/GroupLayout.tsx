import { Navigate, Outlet, useParams } from 'react-router-dom';
import { useGroup, useGroups } from '../lib/hooks';
import { BottomNav, Spinner } from '../components/ui';

export function GroupLayout() {
  const { gid } = useParams();
  const { loading } = useGroups();
  const group = useGroup(gid);
  if (loading) return <Spinner />;
  if (!group) return <Navigate to="/" replace />;

  const items = [
    { to: `/g/${gid}/calendario`, label: 'Calendario', icon: 'calendar' },
    ...(group.modules.includes('shopping') ? [{ to: `/g/${gid}/compra`, label: 'Compra', icon: 'cart' }] : []),
    ...(group.modules.includes('kids') ? [{ to: `/g/${gid}/hijos`, label: 'Hijos', icon: 'baby' }] : []),
    ...(group.modules.includes('pets') ? [{ to: `/g/${gid}/mascotas`, label: 'Mascotas', icon: 'paw' }] : []),
    { to: `/g/${gid}/ajustes`, label: 'Ajustes', icon: 'settings' },
  ];
  return (
    <>
      <Outlet context={group} />
      <BottomNav items={items} />
    </>
  );
}
