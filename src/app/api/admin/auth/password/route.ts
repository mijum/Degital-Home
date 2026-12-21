import { changeAdminPassword } from '../../../../../../backend/handlers/admin/auth';

export async function POST(request: Request) {
  return changeAdminPassword(request);
}
