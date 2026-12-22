import 'server-only';
import { NextResponse } from 'next/server';
import {
  deleteFaqRecord,
  deleteReviewRecord,
  readAdminCmsSnapshot,
  resetCmsSnapshot,
  restoreCmsSnapshot,
  saveSiteSettingsRecord,
  upsertFaqRecord,
  upsertReviewRecord,
} from '@backend/lib/cms-store';
import { verifySameOrigin } from '@backend/lib/csrf';
import {
  isPlainObject,
  stripPrototypePollutionKeys,
  validateFaqInput,
  validateRecordId,
  validateReviewInput,
  validateSiteSettingsInput,
} from '@backend/lib/validation';
import {
  purgeStorefrontCache,
  revalidateAfterSnapshotReplace,
  revalidateFaqs,
  revalidateReviews,
  revalidateSiteSettings,
} from '@backend/services/cms-revalidation';
import { jsonError, readJsonBody, type IdRouteContext } from '@backend/handlers/http';
import { DEFAULT_SITE_SETTINGS } from '@/data/products';
import { requireAdminSession } from '@backend/lib/admin-session';
import { findBefore, recordAdminActivity, savedAs } from '@backend/services/activity-log';
import type { CmsSnapshot } from '@/types/store';

/** For the activity log: how much a restore or reset put in place, without copying the data itself. */
function countRecords(snapshot: CmsSnapshot) {
  return {
    products: snapshot.products.length,
    orders: snapshot.orders.length,
    reviews: snapshot.reviews.length,
    faqs: snapshot.faqs.length,
    coupons: snapshot.coupons?.length ?? 0,
  };
}

/** POST /api/admin/cache */
export async function purgeCmsCache(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  purgeStorefrontCache();

  return NextResponse.json({
    ok: true,
    purged_at: new Date().toISOString(),
  });
}

/** POST /api/admin/faqs */
export async function saveFaq(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const validated = validateFaqInput(parsed.body);
  if (!validated.ok) return jsonError(validated.error, 400);

  try {
    const before = await findBefore((d) => d.faqs.find((x) => x.id === validated.data.id));
    const saved = await upsertFaqRecord(validated.data, session.supabaseAccessToken);
    revalidateFaqs();
    await recordAdminActivity(request, session, {
      action: savedAs(before),
      table: 'faqs',
      recordId: saved.id,
      before,
      after: saved,
    });
    return NextResponse.json({ faq: saved });
  } catch {
    return jsonError('Failed to save FAQ.', 500);
  }
}

/** DELETE /api/admin/faqs/[id] */
export async function deleteFaq(request: Request, { params }: IdRouteContext) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const { id: rawId } = await params;
  const idCheck = validateRecordId(rawId);
  if (!idCheck.ok) return jsonError(idCheck.error, 400);

  try {
    const before = await findBefore((d) => d.faqs.find((x) => x.id === idCheck.data));
    await deleteFaqRecord(idCheck.data, session.supabaseAccessToken);
    revalidateFaqs();
    await recordAdminActivity(request, session, {
      action: 'DELETE',
      table: 'faqs',
      recordId: idCheck.data,
      before,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError('Failed to delete FAQ.', 500);
  }
}

/** POST /api/admin/reviews */
export async function saveReview(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const validated = validateReviewInput(parsed.body);
  if (!validated.ok) return jsonError(validated.error, 400);

  try {
    const before = await findBefore((d) => d.reviews.find((x) => x.id === validated.data.id));
    const saved = await upsertReviewRecord(validated.data, session.supabaseAccessToken);
    revalidateReviews();
    await recordAdminActivity(request, session, {
      action: savedAs(before),
      table: 'reviews',
      recordId: saved.id,
      before,
      after: saved,
    });
    return NextResponse.json({ review: saved });
  } catch {
    return jsonError('Failed to save review.', 500);
  }
}

/** DELETE /api/admin/reviews/[id] */
export async function deleteReview(request: Request, { params }: IdRouteContext) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const { id: rawId } = await params;
  const idCheck = validateRecordId(rawId);
  if (!idCheck.ok) return jsonError(idCheck.error, 400);

  try {
    const before = await findBefore((d) => d.reviews.find((x) => x.id === idCheck.data));
    await deleteReviewRecord(idCheck.data, session.supabaseAccessToken);
    revalidateReviews();
    await recordAdminActivity(request, session, {
      action: 'DELETE',
      table: 'reviews',
      recordId: idCheck.data,
      before,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError('Failed to delete review.', 500);
  }
}

/** POST /api/admin/settings: merges the payload over the current settings, then validates. */
export async function saveSiteSettings(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) {
    return jsonError('Site settings payload must be a JSON object.', 400);
  }

  let currentSettings = DEFAULT_SITE_SETTINGS;
  try {
    const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    currentSettings = data.site_settings;
  } catch {
    return jsonError('Failed to load current site settings.', 500);
  }

  const safeBody = stripPrototypePollutionKeys(rawBody);
  const mergedPayload = {
    ...currentSettings,
    ...safeBody,
  };

  const validated = validateSiteSettingsInput(mergedPayload, DEFAULT_SITE_SETTINGS);
  if (!validated.ok) return jsonError(validated.error, 400);

  try {
    const saved = await saveSiteSettingsRecord(validated.data, session.supabaseAccessToken);
    revalidateSiteSettings();
    await recordAdminActivity(request, session, {
      action: 'UPDATE',
      table: 'site_settings',
      recordId: saved.id,
      before: currentSettings,
      after: saved,
    });
    return NextResponse.json({ site_settings: saved });
  } catch {
    return jsonError('Failed to save site settings.', 500);
  }
}

/** POST /api/admin/reset: restores the demo data. */
export async function resetCms(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const snapshot = await resetCmsSnapshot(session.supabaseAccessToken);
    revalidateAfterSnapshotReplace();
    await recordAdminActivity(request, session, {
      action: 'UPDATE',
      table: 'cms_snapshot',
      after: { operation: 'reset_to_demo', ...countRecords(snapshot) },
    });
    return NextResponse.json({ ok: true, snapshot });
  } catch {
    return jsonError('Failed to reset CMS to demo defaults.', 500);
  }
}

/** GET /api/admin/backup: the whole CMS snapshot as JSON. */
export async function exportCmsBackup() {
  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    return NextResponse.json({
      exported_at: new Date().toISOString(),
      version: 1,
      snapshot: data,
    });
  } catch {
    return jsonError('Failed to export CMS backup.', 500);
  }
}

/** POST /api/admin/backup: accepts `{ snapshot }` or a bare snapshot. */
export async function restoreCmsBackup(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request, 'Invalid JSON backup payload.');
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) {
    return jsonError('Backup payload must be a JSON object.', 400);
  }

  const candidate = isPlainObject(rawBody.snapshot) ? rawBody.snapshot : rawBody;

  if (!Array.isArray(candidate.products) && !isPlainObject(candidate.site_settings)) {
    return jsonError('Backup JSON must contain products or site_settings.', 400);
  }

  try {
    const restored = await restoreCmsSnapshot(
      candidate as Partial<CmsSnapshot>,
      session.supabaseAccessToken
    );
    revalidateAfterSnapshotReplace();
    await recordAdminActivity(request, session, {
      action: 'UPDATE',
      table: 'cms_snapshot',
      after: { operation: 'restore_backup', ...countRecords(restored) },
    });
    return NextResponse.json({ ok: true, snapshot: restored });
  } catch {
    return jsonError('Failed to restore CMS backup.', 500);
  }
}
