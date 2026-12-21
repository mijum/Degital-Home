import { serveUpload } from '../../../../../backend/handlers/uploads';
import type { FilenameRouteContext } from '../../../../../backend/handlers/http';

export async function GET(request: Request, context: FilenameRouteContext) {
  return serveUpload(request, context);
}
