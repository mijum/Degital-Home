import { bulkProductAction } from '../../../../../../backend/handlers/admin/products';

export async function POST(request: Request) {
  return bulkProductAction(request);
}
