import 'server-only';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { resolveContainedUploadPath } from '@backend/lib/upload-security';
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
  const filePath = resolveContainedUploadPath(filename);
  if (!filePath) return jsonError('Not found.', 404);

  const ext = path.extname(filePath).slice(1).toLowerCase();

  try {
    const data = await fs.readFile(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': MIME_MAP[ext] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return jsonError('Not found.', 404);
  }
}
