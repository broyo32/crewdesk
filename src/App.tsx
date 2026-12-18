import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, GroupsProvider, useAuth } from './lib/hooks';
import { KidLooksProvider } from './lib/kidLooks';
import { BirthdaysProvider } from './lib/birthdayEvents';
import { Spinner, ToastProvider } from './components/ui';
import { Login } from './pages/Login';
import { Home } from './pages/Home';
import { CreateGroup } from './pages/CreateGroup';
import { Join } from './pages/Join';
import { Profile } from './pages/Profile';
import { GroupLayout } from './pages/GroupLayout';
import { CalendarPage } from './pages/Calendar';
import { Shopping } from './pages/Shopping';
import { Kids } from './pages/Kids';
import { Pets, PetPage } from './pages/Pets';
import { ChildPage } from './pages/Child';
import { GroupSettings } from './pages/GroupSettings';
import { Plans } from './pages/Plans';
import { UnifiedCalendar } from './pages/UnifiedCalendar';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  return <GroupsProvider><KidLooksProvider><BirthdaysProvider>{children}</BirthdaysProvider></KidLooksProvider></GroupsProvider>;
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<Protected><Home /></Protected>} />
            <Route path="/calendario" element={<Protected><UnifiedCalendar /></Protected>} />
            <Route path="/perfil" element={<Protected><Profile /></Protected>} />
            <Route path="/nuevo" element={<Protected><CreateGroup /></Protected>} />
            <Route path="/unirse/:code" element={<Protected><Join /></Protected>} />
            <Route path="/g/:gid" element={<Protected><GroupLayout /></Protected>}>
              <Route index element={<Navigate to="calendario" replace />} />
              <Route path="calendario" element={<CalendarPage />} />
              <Route path="compra" element={<Shopping />} />
              <Route path="hijos" element={<Kids />} />
              <Route path="hijos/:cid" element={<ChildPage />} />
              <Route path="mascotas" element={<Pets />} />
              <Route path="mascotas/:pid" element={<PetPage />} />
              <Route path="planes" element={<Plans />} />
              <Route path="ajustes" element={<GroupSettings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
