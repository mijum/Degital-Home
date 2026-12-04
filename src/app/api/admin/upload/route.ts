import { handleProtectedMediaUpload } from '../../../../../backend/lib/upload-security';

export async function POST(request: Request) {
  return handleProtectedMediaUpload(request);
}
