import { deleteCurrentCustomerSession, getCurrentCustomer } from '../../../../../backend/handlers/auth/customer';

export async function GET() {
  return getCurrentCustomer();
}

export async function DELETE(request: Request) {
  return deleteCurrentCustomerSession(request);
}
