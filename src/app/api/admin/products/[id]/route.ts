import { deleteProduct, patchProduct } from '../../../../../../backend/handlers/admin/products';
import type { IdRouteContext } from '../../../../../../backend/handlers/http';

export async function PATCH(request: Request, context: IdRouteContext) {
  return patchProduct(request, context);
}

export async function DELETE(request: Request, context: IdRouteContext) {
  return deleteProduct(request, context);
}
