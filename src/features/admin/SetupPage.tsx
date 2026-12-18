import { CenteredMessage } from '../../components/CenteredMessage';

/** Shown when the Supabase settings are missing from .env. */
export function SetupPage() {
  return (
    <CenteredMessage title="Entrada needs its database settings">
      <ol>
        <li>Create a project at supabase.com.</li>
        <li>
          Run <code>supabase/migrations/0001_init.sql</code> in the project’s SQL editor.
        </li>
        <li>
          Copy <code>.env.example</code> to <code>.env</code> and fill in the project URL and publishable key (Project
          Settings → API).
        </li>
        <li>Restart the dev server.</li>
      </ol>
    </CenteredMessage>
  );
}
