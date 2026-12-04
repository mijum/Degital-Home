import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { resetCmsSnapshot } from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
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

  try {
    const snapshot = await resetCmsSnapshot(session.supabaseAccessToken);
    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.products, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.reviews, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.faqs, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.settings, { expire: 0 });
    revalidatePath('/', 'layout');
    revalidatePath('/products');
    revalidatePath('/why-us');
    revalidatePath('/reviews');

    return NextResponse.json({ ok: true, snapshot });
  } catch {
    return NextResponse.json(
      { error: 'Failed to reset CMS to demo defaults.' },
      { status: 500 }
    );
  }
}
