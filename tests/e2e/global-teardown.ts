import { removeFixtures, removeUsers } from './fixtures';

export default async function globalTeardown(): Promise<void> {
  await removeFixtures();
  await removeUsers();
}
