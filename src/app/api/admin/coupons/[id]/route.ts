import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { deleteCouponRecord } from '../../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import { validateRecordId } from '../../../../../../backend/lib/validation';
import { CMS_CACHE_TAGS, requireAdminSession } from '@/lib/cms';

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

  try {
    await deleteCouponRecord(idCheck.data, session.supabaseAccessToken);
    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidatePath('/admin/coupons');
    revalidatePath('/admin');
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete coupon.' },
      { status: 500 }
    );
  }
}
