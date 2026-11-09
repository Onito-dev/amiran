import 'server-only';
import { cache } from 'react';
import { eq } from 'drizzle-orm';
import type { Service } from '../types';
import { findServiceBySlug } from '../utils/serviceRoutes';

export const getPublicService = cache(async (slug: string): Promise<Service | undefined> => {
  const [{ db }, { services }, { initDatabaseIfNeeded }] = await Promise.all([
    import('../db/index'), import('../db/schema'), import('../db/init'),
  ]);
  await initDatabaseIfNeeded();
  const catalog = await db.select().from(services).where(eq(services.isActive, true));
  return findServiceBySlug(catalog as Service[], slug);
});
