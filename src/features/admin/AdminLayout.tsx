import { Link, Outlet } from 'react-router';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { Toaster } from '../../components/Toaster';
import { Wordmark } from '../../components/Wordmark';
import { signOut, useSession } from '../auth/session';
import './AdminLayout.css';

export function AdminLayout() {
  const session = useSession();
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    try {
      await signOut();
    } catch (signOutError: unknown) {
      setError(errorMessage(signOutError));
    }
  }

  return (
    <div className="admin">
      <header className="admin__bar">
        <Link to="/admin" className="admin__home" aria-label="All events">
          <Wordmark />
        </Link>
        <div className="admin__account">
          {session.status === 'signed-in' ? <span className="admin__email">{session.email}</span> : null}
          <button className="btn btn--quiet btn--small" type="button" onClick={() => void handleSignOut()}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </header>
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}
      <Outlet />
      <Toaster />
    </div>
  );
}
