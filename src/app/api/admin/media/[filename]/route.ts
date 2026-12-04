import { promises as fs } from 'node:fs';
import { NextResponse } from 'next/server';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import { resolveContainedUploadPath } from '../../../../../../backend/lib/upload-security';
import { requireAdminSession } from '@/lib/cms';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const { errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  const { filename } = await params;
  const targetPath = resolveContainedUploadPath(filename);
  if (!targetPath) {
    return NextResponse.json({ error: 'Invalid filename.' }, { status: 400 });
  }

  try {
    await fs.unlink(targetPath);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 });
  }
}
