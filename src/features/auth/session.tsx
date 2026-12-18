import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { errorMessage } from '../../api/errors';
import { supabase } from '../../api/supabase';

export type Session =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; email: string; isAdmin: boolean }
  | { status: 'error'; message: string };

const SessionContext = createContext<Session>({ status: 'loading' });

async function resolveSession(email: string | undefined): Promise<Session> {
  const { data, error } = await supabase.rpc('is_admin');
  if (error) return { status: 'error', message: errorMessage(error) };
  return { status: 'signed-in', email: email ?? '', isAdmin: data === true };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, authSession) => {
      if (!authSession) {
        setSession({ status: 'signed-out' });
        return;
      }
      // Supabase warns against awaiting other calls inside this callback; defer the admin check.
      setTimeout(() => {
        void resolveSession(authSession.user.email).then((next) => {
          if (active) setSession(next);
        });
      }, 0);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  return useContext(SessionContext);
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
