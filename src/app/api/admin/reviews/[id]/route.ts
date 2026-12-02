import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { deleteReviewRecord } from '../../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import { validateRecordId } from '../../../../../../backend/lib/validation';
import { requireAdminSession } from '@/lib/cms';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  const { id: rawId } = await params;
  const idCheck = validateRecordId(rawId);
  if (!idCheck.ok) {
    return NextResponse.json({ error: idCheck.error }, { status: 400 });
  }

  await deleteReviewRecord(idCheck.data, session.supabaseAccessToken);
  revalidatePath('/', 'layout');

  return NextResponse.json({ ok: true });
}
