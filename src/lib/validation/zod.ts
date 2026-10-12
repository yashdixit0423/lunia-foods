import { z } from 'zod';

// No `new Function` JIT: the strict CSP (no 'unsafe-eval') would report Zod's eval probe as a
// violation even though Zod falls back safely. Import `z` from here, never from 'zod'.
z.config({ jitless: true });

export { z };
