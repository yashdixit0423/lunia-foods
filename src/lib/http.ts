/** True when the client asked for JSON (our progressive-enhancement fetch does). */
export function wantsJson(request: Request): boolean {
  return (request.headers.get('accept') ?? '').includes('application/json');
}

/** Same-origin path to send a no-JS form submission back to. */
export function backPath(request: Request, fallback: string): string {
  const ref = request.headers.get('referer');
  if (!ref) return fallback;
  try {
    const url = new URL(ref);
    if (url.origin !== new URL(request.url).origin) return fallback;
    return url.pathname;
  } catch {
    return fallback;
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store' } });
}
