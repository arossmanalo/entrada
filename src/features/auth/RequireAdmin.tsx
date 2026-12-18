import { Navigate, useLocation } from 'react-router';
import type { ReactNode } from 'react';
import { CenteredMessage } from '../../components/CenteredMessage';
import { signOut, useSession } from './session';

export function RequireAdmin({ children }: { children: ReactNode }) {
  const session = useSession();
  const location = useLocation();

  if (session.status === 'loading') {
    return <CenteredMessage title="Checking your sign-in…" busy />;
  }
  if (session.status === 'error') {
    return (
      <CenteredMessage title="Couldn’t check your account" tone="error">
        <p>{session.message}</p>
        <button className="btn" type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </CenteredMessage>
    );
  }
  if (session.status === 'signed-out') {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/admin/sign-in?next=${next}`} replace />;
  }
  if (!session.isAdmin) {
    return (
      <CenteredMessage title="This account isn’t an Entrada admin" tone="error">
        <p>
          {session.email} is signed in but isn’t on the admin list. In Supabase, add its user id to the{' '}
          <code>app_admins</code> table, then sign in again.
        </p>
        <button className="btn" type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </CenteredMessage>
    );
  }
  return children;
}
