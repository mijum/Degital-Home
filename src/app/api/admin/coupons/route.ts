import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  readAdminCmsSnapshot,
  upsertCouponRecord,
} from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { validateCouponInput } from '../../../../../backend/lib/validation';
import { CMS_CACHE_TAGS, requireAdminSession } from '@/lib/cms';

export async function GET() {
  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    return NextResponse.json({ coupons: data.coupons ?? [] });
  } catch {
    return NextResponse.json(
      { error: 'Failed to load coupons.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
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

  const validated = validateCouponInput(rawBody);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const saved = await upsertCouponRecord(
      validated.data,
      session.supabaseAccessToken
    );
    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidatePath('/admin/coupons');
    revalidatePath('/admin');
    return NextResponse.json({ coupon: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save coupon.' },
      { status: 500 }
    );
  }
}
