import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Spinner from '../ui/Spinner';

// Wrap routes that need a logged-in user. Visitors are sent to /login,
// and `state.from` remembers where they were going so login can send them back.
export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <Spinner label="Checking your session..." />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

// The opposite: logged-in users don't need to see /login or /register.
// This is also what moves the user on right after a successful login/register:
// the moment `user` is set, this re-renders and redirects. It sends them back to
// the page they came from (including its query, e.g. the dates picked on an item
// page), or to `defaultTo`.
export function GuestRoute({ defaultTo = '/' }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <Spinner />;
  if (isAuthenticated) {
    const from = location.state?.from;
    return <Navigate to={from ? { pathname: from.pathname, search: from.search } : defaultTo} replace />;
  }
  return <Outlet />;
}
