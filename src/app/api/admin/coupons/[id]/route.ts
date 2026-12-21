import { deleteCoupon } from '../../../../../../backend/handlers/admin/coupons';
import type { IdRouteContext } from '../../../../../../backend/handlers/http';

export async function DELETE(request: Request, context: IdRouteContext) {
  return deleteCoupon(request, context);
}
