import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { CalendarDays, LogOut } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { Toaster } from '../../components/Toaster';
import { signOut, useSession } from '../auth/session';
import { JumpMenu } from './JumpMenu';
import './AdminLayout.css';

/** The event id in the address, when the page belongs to one event. */
function eventIdOf(pathname: string): string | null {
  return /^\/admin\/e\/([^/]+)/.exec(pathname)?.[1] ?? null;
}

export function AdminLayout() {
  const session = useSession();
  const { pathname } = useLocation();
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
      <nav className="strip" aria-label="Entrada">
        <Link to="/admin" className="strip__brand" aria-label="Entrada, all events">
          <img src="/logo-192.png" alt="" width={44} height={44} />
        </Link>
        <NavLink to="/admin" end className="strip__item">
          <CalendarDays size={20} aria-hidden="true" />
          <span className="strip__label">Events</span>
        </NavLink>
        <JumpMenu eventId={eventIdOf(pathname)} triggerClassName="strip__item" />
        <button
          className="strip__item strip__item--foot"
          type="button"
          onClick={() => void handleSignOut()}
          title={session.status === 'signed-in' ? `Signed in as ${session.email}` : undefined}
        >
          <LogOut size={20} aria-hidden="true" />
          <span className="strip__label">Sign out</span>
        </button>
      </nav>
      <div className="admin__main">
        {error ? (
          <div className="notice notice--error" role="alert">
            Couldn’t sign out. {error}
          </div>
        ) : null}
        <Outlet />
      </div>
      <Toaster />
    </div>
  );
}
