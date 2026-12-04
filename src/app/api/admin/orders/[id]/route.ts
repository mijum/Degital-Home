import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { updateOrderRecord } from '../../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import {
  validateOrderPatchInput,
  validateRecordId,
} from '../../../../../../backend/lib/validation';
import { requireAdminSession } from '@/lib/cms';

export async function PATCH(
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const patchCheck = validateOrderPatchInput(rawBody);
  if (!patchCheck.ok) {
    return NextResponse.json({ error: patchCheck.error }, { status: 400 });
  }

  try {
    const updated = await updateOrderRecord(
      idCheck.data,
      patchCheck.data,
      session.supabaseAccessToken
    );

    if (!updated) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    revalidatePath('/admin');
    revalidatePath('/admin/orders');

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json(
      { error: 'Failed to update order.' },
      { status: 500 }
    );
  }
}
