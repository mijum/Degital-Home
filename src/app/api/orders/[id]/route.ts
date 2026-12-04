import { NextResponse } from 'next/server';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { validateRecordId } from '../../../../../backend/lib/validation';
import { requireAdminSession } from '@/lib/cms';

/**
 * Block all unauthenticated order lookups or mutations by ID (/api/orders/[id] -> 401).
 * Prevents BOLA / IDOR enumeration of customer phone numbers, emails, and transaction IDs.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }
  const { id } = await params;
  const idCheck = validateRecordId(id);
  if (!idCheck.ok) {
    return NextResponse.json({ error: idCheck.error }, { status: 400 });
  }
  return NextResponse.json(
    { error: 'Use /admin/orders to inspect order records.' },
    { status: 403 }
  );
}

export async function PATCH(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;
  return NextResponse.json(
    { error: 'Use /api/admin/orders/[id] for authenticated order updates.' },
    { status: 403 }
  );
}

export async function DELETE(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;
  return NextResponse.json(
    { error: 'Order deletion is restricted.' },
    { status: 403 }
  );
}
