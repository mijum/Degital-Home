import { completeCustomerAuthCallback } from '../../../../../backend/handlers/auth/customer';

export async function POST(request: Request) {
  return completeCustomerAuthCallback(request);
}
