import { bulkUpdateOrders } from '../../../../../../backend/handlers/admin/orders';

export async function POST(request: Request) {
  return bulkUpdateOrders(request);
}
