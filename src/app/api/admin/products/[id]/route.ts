import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  deleteProductRecord,
  readAdminCmsSnapshot,
  upsertProductRecord,
} from '../../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import {
  validateProductPatchInput,
  validateRecordId,
} from '../../../../../../backend/lib/validation';
import { CMS_CACHE_TAGS, requireAdminSession } from '@/lib/cms';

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
  const id = idCheck.data;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
  const existing = data.products.find((p) => p.id === id);

  if (!existing) {
    return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
  }

  const validated = validateProductPatchInput(existing, rawBody);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const saved = await upsertProductRecord(
    validated.data,
    session.supabaseAccessToken
  );

  revalidateTag(CMS_CACHE_TAGS.products, 'max');
  revalidateTag(CMS_CACHE_TAGS.all, 'max');
  revalidatePath('/', 'layout');
  revalidatePath('/products');
  revalidatePath(`/products/${saved.slug}`);

  return NextResponse.json({ product: saved });
}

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

  await deleteProductRecord(idCheck.data, session.supabaseAccessToken);
  revalidateTag(CMS_CACHE_TAGS.products, 'max');
  revalidateTag(CMS_CACHE_TAGS.all, 'max');
  revalidatePath('/', 'layout');
  revalidatePath('/products');

  return NextResponse.json({ ok: true });
}
