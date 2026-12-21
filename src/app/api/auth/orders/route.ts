import { listCurrentCustomerOrders } from '../../../../../backend/handlers/auth/customer';

export async function GET() {
  return listCurrentCustomerOrders();
}
