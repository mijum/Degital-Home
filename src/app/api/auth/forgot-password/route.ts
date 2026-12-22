import { forgotCustomerPassword } from '@backend/handlers/auth/customer';

export async function POST(request: Request) {
  return forgotCustomerPassword(request);
}
