import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { restoreSession } from '../lib/api';
import type { PermissionModule } from '../lib/permissions';
import { canView } from '../lib/permissions';
import { useSession } from '../lib/session';
import { LoadingState } from '../shared/AsyncState';

export function ProtectedRoute({ children, permission, anyPermission }: { children: ReactNode; permission?: PermissionModule; anyPermission?: PermissionModule[] }) {
  const user = useSession((state) => state.user);
  const [restoring, setRestoring] = useState(!user);
  const location = useLocation();
  useEffect(() => {
    if (user) { setRestoring(false); return; }
    let active = true;
    restoreSession().catch(() => undefined).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [user]);
  if (restoring) return <main className="restore-session"><LoadingState label="Memulihkan sesi" /></main>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (permission && !canView(permission, user.permissions)) return <Navigate to="/tidak-diizinkan" replace />;
  if (anyPermission?.length && !anyPermission.some((item) => canView(item, user.permissions))) return <Navigate to="/tidak-diizinkan" replace />;
  return children;
}
