import { adminLogout } from '../../../../../../backend/handlers/admin/auth';

export async function POST(request: Request) {
  return adminLogout(request);
}
