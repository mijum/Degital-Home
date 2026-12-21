import { blockOrderDelete, blockOrderLookup, blockOrderPatch } from '../../../../../backend/handlers/orders';
import type { IdRouteContext } from '../../../../../backend/handlers/http';

export async function GET(request: Request, context: IdRouteContext) {
  return blockOrderLookup(request, context);
}

export async function PATCH(request: Request) {
  return blockOrderPatch(request);
}

export async function DELETE(request: Request) {
  return blockOrderDelete(request);
}
