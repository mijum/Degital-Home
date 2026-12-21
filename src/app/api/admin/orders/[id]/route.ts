import { patchOrder } from '../../../../../../backend/handlers/admin/orders';
import type { IdRouteContext } from '../../../../../../backend/handlers/http';

export async function PATCH(request: Request, context: IdRouteContext) {
  return patchOrder(request, context);
}
