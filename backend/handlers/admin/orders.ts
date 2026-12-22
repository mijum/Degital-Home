import 'server-only';
import { NextResponse } from 'next/server';
import { bulkUpdateOrdersStatus, updateOrderRecord } from '@backend/lib/cms-store';
import { verifySameOrigin } from '@backend/lib/csrf';
import {
  isPlainObject,
  validateOrderPatchInput,
  validateOrderStatusInput,
  validateRecordId,
} from '@backend/lib/validation';
import { revalidateAdminOrders } from '@backend/services/cms-revalidation';
import { jsonError, readJsonBody, type IdRouteContext } from '@backend/handlers/http';
import { requireAdminSession } from '@backend/lib/admin-session';

/** PATCH /api/admin/orders/[id] */
export async function patchOrder(request: Request, { params }: IdRouteContext) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const { id: rawId } = await params;
  const idCheck = validateRecordId(rawId);
  if (!idCheck.ok) return jsonError(idCheck.error, 400);

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const patchCheck = validateOrderPatchInput(parsed.body);
  if (!patchCheck.ok) return jsonError(patchCheck.error, 400);

  try {
    const updated = await updateOrderRecord(
      idCheck.data,
      patchCheck.data,
      session.supabaseAccessToken
    );

    if (!updated) return jsonError('Order not found.', 404);

    revalidateAdminOrders();
    return NextResponse.json({ order: updated });
  } catch {
    return jsonError('Failed to update order.', 500);
  }
}

/** POST /api/admin/orders/bulk: one status for 1–100 orders. */
export async function bulkUpdateOrders(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  if (!isPlainObject(body)) return jsonError('Invalid payload.', 400);

  const statusCheck = validateOrderStatusInput({ status: body.status });
  if (!statusCheck.ok) return jsonError(statusCheck.error, 400);

  if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > 100) {
    return jsonError('Select between 1 and 100 orders.', 400);
  }

  const ids: string[] = [];
  for (const rawId of body.ids) {
    const check = validateRecordId(rawId);
    if (!check.ok) return jsonError(check.error, 400);
    ids.push(check.data);
  }

  try {
    const updatedCount = await bulkUpdateOrdersStatus(
      ids,
      statusCheck.data,
      session.supabaseAccessToken
    );
    revalidateAdminOrders();
    return NextResponse.json({ updatedCount, status: statusCheck.data });
  } catch {
    return jsonError('Failed to update orders.', 500);
  }
}
