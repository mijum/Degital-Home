import { resetCms } from '../../../../../backend/handlers/admin/content';

export async function POST(request: Request) {
  return resetCms(request);
}
