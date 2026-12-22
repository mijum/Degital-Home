import { listMedia, uploadMedia } from '@backend/handlers/admin/media';

export async function GET() {
  return listMedia();
}

export async function POST(request: Request) {
  return uploadMedia(request);
}
