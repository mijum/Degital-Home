import 'server-only';
import { NextResponse } from 'next/server';
import {
  deleteCouponRecord,
  readAdminCmsSnapshot,
  upsertCouponRecord,
} from '@backend/lib/cms-store';
import { verifySameOrigin } from '@backend/lib/csrf';
import { validateCouponInput, validateRecordId } from '@backend/lib/validation';
import { revalidateCoupons } from '@backend/services/cms-revalidation';
import { jsonError, readJsonBody, type IdRouteContext } from '@backend/handlers/http';
import { requireAdminSession } from '@backend/lib/admin-session';
import { findBefore, recordAdminActivity, savedAs } from '@backend/services/activity-log';

/** GET /api/admin/coupons */
export async function listCoupons() {
  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    return NextResponse.json({ coupons: data.coupons ?? [] });
  } catch {
    return jsonError('Failed to load coupons.', 500);
  }
}

/** POST /api/admin/coupons */
export async function saveCoupon(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const validated = validateCouponInput(parsed.body);
  if (!validated.ok) return jsonError(validated.error, 400);

  try {
    const before = await findBefore((d) => d.coupons?.find((x) => x.id === validated.data.id));
    const saved = await upsertCouponRecord(validated.data, session.supabaseAccessToken);
    revalidateCoupons();
    await recordAdminActivity(request, session, {
      action: savedAs(before),
      table: 'coupons',
      recordId: saved.id,
      before,
      after: saved,
    });
    return NextResponse.json({ coupon: saved });
  } catch {
    return jsonError('Failed to save coupon.', 500);
  }
}

/** DELETE /api/admin/coupons/[id] */
export async function deleteCoupon(request: Request, { params }: IdRouteContext) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const { id: rawId } = await params;
  const idCheck = validateRecordId(rawId);
  if (!idCheck.ok) return jsonError(idCheck.error, 400);

  try {
    const before = await findBefore((d) => d.coupons?.find((x) => x.id === idCheck.data));
    await deleteCouponRecord(idCheck.data, session.supabaseAccessToken);
    revalidateCoupons();
    await recordAdminActivity(request, session, {
      action: 'DELETE',
      table: 'coupons',
      recordId: idCheck.data,
      before,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError('Failed to delete coupon.', 500);
  }
}
