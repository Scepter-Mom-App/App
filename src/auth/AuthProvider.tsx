import { loadVerseRemovals } from '../lib/verseRemovals';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { fetchProfile, type Profile } from '../lib/profile';

type AuthState = {
  client: SupabaseClient | null;
  /** false while we check whether she is already signed in */
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  setProfile: (p: Profile) => void;
  signOut: () => Promise<void>;
  /** set if loading her profile failed */
  error: string | null;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ client, children }: { client: SupabaseClient | null; children: ReactNode }) {
  const [ready, setReady] = useState(!client);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;

    const load = async (s: Session | null) => {
      setSession(s);
      setError(null);
      if (!s) {
        setProfile(null);
        setReady(true);
        return;
      }
      void loadVerseRemovals(client);
      try {
        const p = await fetchProfile(client, s.user.id);
        if (!cancelled) setProfile(p);
      } catch {
        if (!cancelled) setError('We couldn’t load your details. Please check your connection and try again.');
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    client.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = client.auth.onAuthStateChange((event, s) => {
      // Token refreshes don't change who she is; avoid refetching.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Defer: Supabase recommends not awaiting other calls inside this callback.
        setTimeout(() => load(s), 0);
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [client]);

  const signOut = useCallback(async () => {
    await client?.auth.signOut();
    setSession(null);
    setProfile(null);
  }, [client]);

  const value = useMemo(
    () => ({ client, ready, session, profile, setProfile, signOut, error }),
    [client, ready, session, profile, signOut, error],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
