import { customerLogin } from '../../../../../backend/handlers/auth/customer';

export async function POST(request: Request) {
  return customerLogin(request);
}
