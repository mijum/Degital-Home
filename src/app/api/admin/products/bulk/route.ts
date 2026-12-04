import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  bulkUpdateProducts,
  reorderProducts,
} from '../../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import {
  isPlainObject,
  validateRecordId,
} from '../../../../../../backend/lib/validation';
import { CMS_CACHE_TAGS, requireAdminSession } from '@/lib/cms';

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

  const action = body.action;

  if (action === 'reorder') {
    if (!Array.isArray(body.orderedIds) || body.orderedIds.length === 0) {
      return NextResponse.json(
        { error: 'orderedIds array is required.' },
        { status: 400 }
      );
    }
    const orderedIds: string[] = [];
    for (const rawId of body.orderedIds) {
      const check = validateRecordId(rawId);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      orderedIds.push(check.data);
    }
    try {
      const products = await reorderProducts(
        orderedIds,
        session.supabaseAccessToken
      );
      revalidateTag(CMS_CACHE_TAGS.products, { expire: 0 });
      revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
      revalidatePath('/', 'layout');
      revalidatePath('/products');
      return NextResponse.json({ products });
    } catch {
      return NextResponse.json(
        { error: 'Failed to reorder products.' },
        { status: 500 }
      );
    }
  }

  if (action !== 'activate' && action !== 'deactivate' && action !== 'delete') {
    return NextResponse.json({ error: 'Invalid bulk action.' }, { status: 400 });
  }

  if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > 100) {
    return NextResponse.json(
      { error: 'Select between 1 and 100 products.' },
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
    const products = await bulkUpdateProducts(
      ids,
      action,
      session.supabaseAccessToken
    );
    revalidateTag(CMS_CACHE_TAGS.products, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidatePath('/', 'layout');
    revalidatePath('/products');
    return NextResponse.json({ products });
  } catch {
    return NextResponse.json(
      { error: 'Failed to update products.' },
      { status: 500 }
    );
  }
}
