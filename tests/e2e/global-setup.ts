import { createFixtures, createUsers } from './fixtures';

export default async function globalSetup(): Promise<void> {
  await createFixtures();
  await createUsers();
}
