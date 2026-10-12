/** Only same-site paths are allowed as post-auth redirects (no open redirects). */
export function safeNext(next: string | null | undefined, fallback = '/account'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return fallback;
  return next;
}

/** Map Supabase Auth errors to messages that don't reveal whether an account exists. */
export function authErrorMessage(code: string | undefined, fallback: string): string {
  switch (code) {
    case 'invalid_credentials':
      return 'That email and password don’t match. Please try again.';
    case 'weak_password':
      return 'Choose a stronger password (at least 8 characters).';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Too many attempts. Please wait a few minutes.';
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email may already exist. Try signing in or resetting your password.';
    default:
      return fallback;
  }
}
