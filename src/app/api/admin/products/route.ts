import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  readAdminCmsSnapshot,
  upsertProductRecord,
} from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { validateProductInput } from '../../../../../backend/lib/validation';
import { CMS_CACHE_TAGS, requireAdminSession } from '@/lib/cms';

export async function GET() {
  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { data, source } = await readAdminCmsSnapshot(
      session.supabaseAccessToken
    );
    return NextResponse.json({ products: data.products, source });
  } catch {
    return NextResponse.json(
      { error: 'Failed to load products.' },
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

  const validated = validateProductInput(rawBody);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const saved = await upsertProductRecord(
      validated.data,
      session.supabaseAccessToken
    );

    revalidateTag(CMS_CACHE_TAGS.products, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidatePath('/');
    revalidatePath('/', 'layout');
    revalidatePath('/products');
    revalidatePath(`/products/${saved.slug}`);

    return NextResponse.json({ product: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save product.' },
      { status: 500 }
    );
  }
}
