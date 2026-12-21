import { deleteMedia } from '../../../../../../backend/handlers/admin/media';
import type { FilenameRouteContext } from '../../../../../../backend/handlers/http';

export async function DELETE(request: Request, context: FilenameRouteContext) {
  return deleteMedia(request, context);
}
