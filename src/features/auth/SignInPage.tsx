import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { errorMessage } from '../../api/errors';
import { supabase } from '../../api/supabase';
import { Guilloche } from '../../components/Guilloche';
import { Wordmark } from '../../components/Wordmark';
import { useSession } from './session';
import './SignInPage.css';

/** Only allow returning to a path inside the app. */
function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/admin';
}

export function SignInPage() {
  const session = useSession();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session.status === 'signed-in' && session.isAdmin) {
    return <Navigate to={safeNext(params.get('next'))} replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSubmitting(false);
    if (signInError) {
      setError(
        signInError.message === 'Invalid login credentials'
          ? 'That email and password don’t match. Check them and try again.'
          : errorMessage(signInError),
      );
    }
  }

  return (
    <main className="sign-in">
      <section className="sign-in__face">
        <Guilloche className="sign-in__rosette" />
        <Wordmark size="lg" />
        <p className="sign-in__line">Check-in, the raffle and every activity of the evening, run from one place.</p>
        <ul className="sign-in__zones" aria-hidden="true">
          <li data-zone="setup" />
          <li data-zone="guests" />
          <li data-zone="activities" />
          <li data-zone="results" />
        </ul>
      </section>
      <div className="sign-in__panel">
        <h1>Sign in to run your events</h1>
        <form className="sign-in__form" onSubmit={(event) => void handleSubmit(event)}>
          <label className="field">
            <span className="field__label">Email</span>
            <input
              className="input"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Password</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error ? (
            <div className="notice notice--error" role="alert">
              {error}
            </div>
          ) : null}
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  );
}
