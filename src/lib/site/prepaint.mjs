// Runs before first paint: enables reveal styles and restores a dismissed announcement (no flash,
// no CLS). Shared by BaseLayout (renders it) and astro.config.mjs (adds its CSP hash), so the two
// can never drift. Keep it tiny and static — the announcement text comes from <html data-*>.
import { createHash } from 'node:crypto';

export const PREPAINT_SCRIPT =
  "document.documentElement.classList.add('js');try{const t=document.documentElement.dataset.announcement;if(t&&localStorage.getItem('lf-announcement-dismissed')===t)document.documentElement.dataset.announcementHidden=''}catch{}";

/** @type {`sha256-${string}`} */
export const PREPAINT_HASH = `sha256-${createHash('sha256').update(PREPAINT_SCRIPT).digest('base64')}`;
