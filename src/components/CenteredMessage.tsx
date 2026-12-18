import type { ReactNode } from 'react';
import './CenteredMessage.css';

interface Props {
  title: string;
  busy?: boolean;
  tone?: 'neutral' | 'error';
  children?: ReactNode;
}

/** Full-page state: loading, not found, misconfigured. */
export function CenteredMessage({ title, busy = false, tone = 'neutral', children }: Props) {
  return (
    <main className={`centered-message centered-message--${tone}`} aria-busy={busy}>
      <div className="centered-message__inner">
        {busy ? <span className="spinner" aria-hidden="true" /> : null}
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
