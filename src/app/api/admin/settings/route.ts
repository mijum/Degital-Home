import { saveSiteSettings } from '../../../../../backend/handlers/admin/content';

export async function POST(request: Request) {
  return saveSiteSettings(request);
}
