import { purgeCmsCache } from '../../../../../backend/handlers/admin/content';

export async function POST(request: Request) {
  return purgeCmsCache(request);
}
