import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { bulkUpdateOrdersStatus } from '../../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import {
  isPlainObject,
  validateOrderStatusInput,
  validateRecordId,
} from '../../../../../../backend/lib/validation';
import { requireAdminSession } from '@/lib/cms';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  if (!isPlainObject(body)) {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const statusCheck = validateOrderStatusInput({ status: body.status });
  if (!statusCheck.ok) {
    return NextResponse.json({ error: statusCheck.error }, { status: 400 });
  }

  if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > 100) {
    return NextResponse.json(
      { error: 'Select between 1 and 100 orders.' },
      { status: 400 }
    );
  }

  const ids: string[] = [];
  for (const rawId of body.ids) {
    const check = validateRecordId(rawId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    ids.push(check.data);
  }

  try {
    const updatedCount = await bulkUpdateOrdersStatus(
      ids,
      statusCheck.data,
      session.supabaseAccessToken
    );

    revalidatePath('/admin');
    revalidatePath('/admin/orders');

    return NextResponse.json({ updatedCount, status: statusCheck.data });
  } catch {
    return NextResponse.json(
      { error: 'Failed to update orders.' },
      { status: 500 }
    );
  }
}
