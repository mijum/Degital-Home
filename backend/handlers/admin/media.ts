import 'server-only';
import { promises as fs } from 'node:fs';
import { NextResponse } from 'next/server';
import { verifySameOrigin } from '@backend/lib/csrf';
import {
  handleProtectedMediaUpload,
  resolveContainedUploadPath,
} from '@backend/lib/upload-security';
import { listAllMediaAssets } from '@backend/services/media-library';
import { jsonError, type FilenameRouteContext } from '@backend/handlers/http';
import { requireAdminSession } from '@backend/lib/admin-session';

/** GET /api/admin/media */
export async function listMedia() {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const assets = await listAllMediaAssets();
  return NextResponse.json({ assets });
}

/** POST /api/admin/media and POST /api/admin/upload (CSRF, admin session and file checks live in upload-security). */
export function uploadMedia(request: Request) {
  return handleProtectedMediaUpload(request);
}

/** DELETE /api/admin/media/[filename]: only files inside the uploads folder. */
export async function deleteMedia(request: Request, { params }: FilenameRouteContext) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const { filename } = await params;
  const targetPath = resolveContainedUploadPath(filename);
  if (!targetPath) return jsonError('Invalid filename.', 400);

  try {
    await fs.unlink(targetPath);
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError('File not found.', 404);
  }
}
