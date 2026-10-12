import { useState, type SubmitEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth';
import { sb } from '../supabase';
import { Button, TextInput } from '../ui';

/** Sign-in only. There is no admin sign-up: roles are granted with scripts/grant-admin.mjs. */
export default function LoginPage() {
  const { session, role, loading } = useAuth();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = params.get('next');
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';

  if (!loading && session && role) return <Navigate to={safeNext} replace />;

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await sb().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err)
      setError(
        err.code === 'invalid_credentials'
          ? 'Email or password is incorrect.'
          : 'Sign-in failed. Please try again.',
      );
  };

  return (
    <main className="ad-login">
      <form onSubmit={submit} className="ad-card ad-login-card" aria-labelledby="ad-login-title">
        <p className="ad-brand">
          Lunia Foods <span>Admin</span>
        </p>
        <h1 id="ad-login-title">Sign in</h1>
        {session && !role && !loading && (
          <p className="ad-error" role="alert">
            This account doesn’t have admin access.
          </p>
        )}
        {error && (
          <p className="ad-error" role="alert">
            {error}
          </p>
        )}
        <TextInput
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextInput
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" variant="primary" busy={busy}>
          Sign in
        </Button>
        <p className="ad-hint">
          Admin access is granted by an administrator. There is no sign-up here.
        </p>
      </form>
    </main>
  );
}
