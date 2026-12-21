import { customerLogout } from '../../../../../backend/handlers/auth/customer';

export async function POST(request: Request) {
  return customerLogout(request);
}
