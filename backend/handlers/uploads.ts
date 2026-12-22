import 'server-only';
import { NextResponse } from 'next/server';
import { logRedactedError } from '@backend/lib/logger';
import { isUploadFilename, readUpload } from '@backend/lib/media-storage';
import { jsonError, type FilenameRouteContext } from '@backend/handlers/http';

const MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

/** GET /api/uploads/[filename]: serves an uploaded picture with locked-down headers. */
export async function serveUpload(_request: Request, { params }: FilenameRouteContext) {
  const { filename } = await params;
  if (!isUploadFilename(filename)) return jsonError('Not found.', 404);

  try {
    const data = await readUpload(filename);
    if (!data) return jsonError('Not found.', 404);
    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type':
          MIME_MAP[filename.split('.').pop() ?? ''] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
        'Cross-Origin-Resource-Policy': 'same-origin',
        // Names are never reused. s-maxage: Vercel's network keeps a copy for a day, so most views
        // do not reach the function or Supabase.
        'Cache-Control': 'public, max-age=31536000, s-maxage=86400, immutable',
      },
    });
  } catch (err) {
    logRedactedError('media-read', err);
    return jsonError('This picture is not available right now.', 503);
  }
}
