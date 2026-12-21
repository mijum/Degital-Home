import { adminLogin } from '../../../../../../backend/handlers/admin/auth';

export async function POST(request: Request) {
  return adminLogin(request);
}
