import { getSupabaseEnv } from '../supabase-rest';
import { LocalCmsRepository } from './local-adapter';
import type { CmsRepository } from './repository';
import { SupabaseCmsRepository } from './supabase-adapter';

export * from './repository';
export { LocalCmsRepository } from './local-adapter';
export { SupabaseCmsRepository } from './supabase-adapter';

const defaultLocalRepo = new LocalCmsRepository();
const defaultSupabaseRepo = new SupabaseCmsRepository();

export function getCmsDataSource(): 'supabase' | 'local' {
  return getSupabaseEnv().enabled ? 'supabase' : 'local';
}

export function getCmsRepository(): CmsRepository {
  return getSupabaseEnv().enabled ? defaultSupabaseRepo : defaultLocalRepo;
}
