import { deleteFaq } from '../../../../../../backend/handlers/admin/content';
import type { IdRouteContext } from '../../../../../../backend/handlers/http';

export async function DELETE(request: Request, context: IdRouteContext) {
  return deleteFaq(request, context);
}
