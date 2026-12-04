import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  readAdminCmsSnapshot,
  restoreCmsSnapshot,
} from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { isPlainObject } from '../../../../../backend/lib/validation';
import { CMS_CACHE_TAGS, requireAdminSession } from '@/lib/cms';
import type { CmsSnapshot } from '@/types/store';

export async function GET() {
  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    return NextResponse.json({
      exported_at: new Date().toISOString(),
      version: 1,
      snapshot: data,
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to export CMS backup.' },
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
      { error: 'Invalid JSON backup payload.' },
      { status: 400 }
    );
  }

  if (!isPlainObject(rawBody)) {
    return NextResponse.json(
      { error: 'Backup payload must be a JSON object.' },
      { status: 400 }
    );
  }

  const candidate = isPlainObject(rawBody.snapshot)
    ? rawBody.snapshot
    : rawBody;

  if (
    !Array.isArray(candidate.products) &&
    !isPlainObject(candidate.site_settings)
  ) {
    return NextResponse.json(
      { error: 'Backup JSON must contain products or site_settings.' },
      { status: 400 }
    );
  }

  try {
    const restored = await restoreCmsSnapshot(
      candidate as Partial<CmsSnapshot>,
      session.supabaseAccessToken
    );

    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.products, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.reviews, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.faqs, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.settings, { expire: 0 });
    revalidatePath('/', 'layout');
    revalidatePath('/products');
    revalidatePath('/why-us');
    revalidatePath('/reviews');

    return NextResponse.json({ ok: true, snapshot: restored });
  } catch {
    return NextResponse.json(
      { error: 'Failed to restore CMS backup.' },
      { status: 500 }
    );
  }
}
