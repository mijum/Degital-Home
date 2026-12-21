import { listMedia, uploadMedia } from '../../../../../backend/handlers/admin/media';

// Kept for `src/app/admin/(dashboard)/media/page.tsx` and the admin media components, which
// import these from this route file. They now live in backend/services/media-library.ts.
export { listAllMediaAssets, type MediaAssetItem } from '../../../../../backend/services/media-library';

export async function GET() {
  return listMedia();
}

export async function POST(request: Request) {
  return uploadMedia(request);
}
