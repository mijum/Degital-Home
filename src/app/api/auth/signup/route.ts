import { customerSignup } from '../../../../../backend/handlers/auth/customer';

export async function POST(request: Request) {
  return customerSignup(request);
}
