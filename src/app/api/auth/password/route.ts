import { changeCustomerPassword } from '../../../../../backend/handlers/auth/customer';

export async function POST(request: Request) {
  return changeCustomerPassword(request);
}
