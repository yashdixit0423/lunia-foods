import { removeFixtures } from './fixtures';

export default async function globalTeardown(): Promise<void> {
  await removeFixtures();
}
