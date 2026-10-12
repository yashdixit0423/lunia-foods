import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { sb } from './supabase';

export type Role = 'admin' | 'staff' | null;
interface AuthState {
  session: Session | null;
  role: Role;
  loading: boolean;
  email: string | null;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<AuthState>({
  session: null,
  role: null,
  loading: true,
  email: null,
  signOut: async () => {},
});
export const useAuth = () => useContext(AuthCtx);

async function loadRole(): Promise<Role> {
  // The role is decided by the database (user_roles via security-definer checks), never by the client.
  const [{ data: admin }, { data: staff }] = await Promise.all([
    sb().rpc('is_admin'),
    sb().rpc('is_staff'),
  ]);
  return admin ? 'admin' : staff ? 'staff' : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const apply = async (s: Session | null) => {
      const r = s ? await loadRole() : null;
      if (!active) return;
      setSession(s);
      setRole(r);
      setLoading(false);
    };
    sb()
      .auth.getSession()
      .then(({ data }) => apply(data.session));
    const { data: sub } = sb().auth.onAuthStateChange((_event, s) => {
      void apply(s);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await sb().auth.signOut();
  };

  return (
    <AuthCtx.Provider
      value={{ session, role, loading, email: session?.user.email ?? null, signOut }}
    >
      {children}
    </AuthCtx.Provider>
  );
}
