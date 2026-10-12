// Load or remove the E2E fixture products in the LOCAL Supabase (for manual QA / Lighthouse).
//   node --experimental-strip-types scripts/fixtures.mts up|down
import { createFixtures, removeFixtures } from '../tests/e2e/fixtures.ts';

const cmd = process.argv[2];
if (cmd === 'up') await createFixtures();
else if (cmd === 'down') await removeFixtures();
else {
  console.error('usage: fixtures.mts up|down');
  process.exit(1);
}
console.log(`fixtures ${cmd}`);
