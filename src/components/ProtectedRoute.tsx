import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { Role } from '../types';
import { LoadingState } from './ui';

/** Exige login; com role="admin", exige também perfil de proprietário. */
export function ProtectedRoute({ role }: { role?: Role }) {
  const { session, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingState label="Verificando acesso..." />;
  if (!session) return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  if (role === 'admin' && profile?.role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}
