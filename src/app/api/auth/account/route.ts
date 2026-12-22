import { deleteCurrentCustomerAccount } from '@backend/handlers/auth/customer';

export async function DELETE(request: Request) {
  return deleteCurrentCustomerAccount(request);
}
