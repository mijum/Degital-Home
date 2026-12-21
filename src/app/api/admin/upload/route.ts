import { uploadMedia } from '../../../../../backend/handlers/admin/media';

export async function POST(request: Request) {
  return uploadMedia(request);
}
