import 'server-only';
import { NextResponse } from 'next/server';
import {
  bulkUpdateProducts,
  deleteProductRecord,
  readAdminCmsSnapshot,
  reorderProducts,
  upsertProductRecord,
} from '@backend/lib/cms-store';
import { verifySameOrigin } from '@backend/lib/csrf';
import {
  isPlainObject,
  validateProductInput,
  validateProductPatchInput,
  validateRecordId,
} from '@backend/lib/validation';
import { revalidateProduct, revalidateProductList } from '@backend/services/cms-revalidation';
import { jsonError, readJsonBody, type IdRouteContext } from '@backend/handlers/http';
import { requireAdminSession } from '@backend/lib/admin-session';
import { findBefore, recordAdminActivity, savedAs } from '@backend/services/activity-log';
import type { Product } from '@/types/store';

/** GET /api/admin/products */
export async function listAdminProducts() {
  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const { data, source } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    return NextResponse.json({ products: data.products, source });
  } catch {
    return jsonError('Failed to load products.', 500);
  }
}

/** POST /api/admin/products */
export async function saveProduct(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const validated = validateProductInput(parsed.body);
  if (!validated.ok) return jsonError(validated.error, 400);

  try {
    const before = await findBefore((d) => d.products.find((x) => x.id === validated.data.id));
    const saved = await upsertProductRecord(validated.data, session.supabaseAccessToken);
    revalidateProduct(saved.slug);
    await recordAdminActivity(request, session, {
      action: savedAs(before),
      table: 'products',
      recordId: saved.id,
      before,
      after: saved,
    });
    return NextResponse.json({ product: saved });
  } catch {
    return jsonError('Failed to save product.', 500);
  }
}

/** PATCH /api/admin/products/[id]: a partial update validated against the stored product. */
export async function patchProduct(request: Request, { params }: IdRouteContext) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const { id: rawId } = await params;
  const idCheck = validateRecordId(rawId);
  if (!idCheck.ok) return jsonError(idCheck.error, 400);
  const id = idCheck.data;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  let existing: Product | undefined;
  try {
    const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    existing = data.products.find((p) => p.id === id);
  } catch {
    return jsonError('Failed to load product.', 500);
  }

  if (!existing) return jsonError('Product not found.', 404);

  const validated = validateProductPatchInput(existing, parsed.body);
  if (!validated.ok) return jsonError(validated.error, 400);

  try {
    const saved = await upsertProductRecord(validated.data, session.supabaseAccessToken);
    revalidateProduct(saved.slug);
    await recordAdminActivity(request, session, {
      action: 'UPDATE',
      table: 'products',
      recordId: saved.id,
      before: existing,
      after: saved,
    });
    return NextResponse.json({ product: saved });
  } catch {
    return jsonError('Failed to update product.', 500);
  }
}

/** DELETE /api/admin/products/[id] */
export async function deleteProduct(request: Request, { params }: IdRouteContext) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const { id: rawId } = await params;
  const idCheck = validateRecordId(rawId);
  if (!idCheck.ok) return jsonError(idCheck.error, 400);

  try {
    const before = await findBefore((d) => d.products.find((x) => x.id === idCheck.data));
    await deleteProductRecord(idCheck.data, session.supabaseAccessToken);
    revalidateProduct();
    await recordAdminActivity(request, session, {
      action: 'DELETE',
      table: 'products',
      recordId: idCheck.data,
      before,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError('Failed to delete product.', 500);
  }
}

/** POST /api/admin/products/bulk: `reorder`, or `activate` / `deactivate` / `delete` for 1–100 ids. */
export async function bulkProductAction(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  if (!isPlainObject(body)) return jsonError('Invalid payload.', 400);

  const action = body.action;

  if (action === 'reorder') {
    if (!Array.isArray(body.orderedIds) || body.orderedIds.length === 0) {
      return jsonError('orderedIds array is required.', 400);
    }
    const orderedIds: string[] = [];
    for (const rawId of body.orderedIds) {
      const check = validateRecordId(rawId);
      if (!check.ok) return jsonError(check.error, 400);
      orderedIds.push(check.data);
    }
    try {
      const products = await reorderProducts(orderedIds, session.supabaseAccessToken);
      revalidateProductList();
      await recordAdminActivity(request, session, {
        action: 'UPDATE',
        table: 'products',
        after: { operation: 'reorder', ids: orderedIds.join(', ') },
      });
      return NextResponse.json({ products });
    } catch {
      return jsonError('Failed to reorder products.', 500);
    }
  }

  if (action !== 'activate' && action !== 'deactivate' && action !== 'delete') {
    return jsonError('Invalid bulk action.', 400);
  }

  if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > 100) {
    return jsonError('Select between 1 and 100 products.', 400);
  }

  const ids: string[] = [];
  for (const rawId of body.ids) {
    const check = validateRecordId(rawId);
    if (!check.ok) return jsonError(check.error, 400);
    ids.push(check.data);
  }

  try {
    const products = await bulkUpdateProducts(ids, action, session.supabaseAccessToken);
    revalidateProductList();
    await recordAdminActivity(request, session, {
      action: action === 'delete' ? 'DELETE' : 'UPDATE',
      table: 'products',
      after: { operation: `bulk_${action}`, ids: ids.join(', ') },
    });
    return NextResponse.json({ products });
  } catch {
    return jsonError('Failed to update products.', 500);
  }
}
