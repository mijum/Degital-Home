import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { CMS_CACHE_TAGS, requireAdminSession } from '@/lib/cms';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const { errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
  revalidateTag(CMS_CACHE_TAGS.products, { expire: 0 });
  revalidateTag(CMS_CACHE_TAGS.reviews, { expire: 0 });
  revalidateTag(CMS_CACHE_TAGS.faqs, { expire: 0 });
  revalidateTag(CMS_CACHE_TAGS.settings, { expire: 0 });

  revalidatePath('/');
  revalidatePath('/', 'layout');
  revalidatePath('/products');
  revalidatePath('/why-us');
  revalidatePath('/reviews');

  return NextResponse.json({
    ok: true,
    purged_at: new Date().toISOString(),
  });
}
