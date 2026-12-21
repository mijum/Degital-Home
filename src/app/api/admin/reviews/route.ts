import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { upsertReviewRecord } from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { validateReviewInput } from '../../../../../backend/lib/validation';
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const validated = validateReviewInput(rawBody);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const saved = await upsertReviewRecord(
      validated.data,
      session.supabaseAccessToken
    );

    revalidateTag(CMS_CACHE_TAGS.reviews, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidatePath('/');
    revalidatePath('/', 'layout');
    revalidatePath('/reviews');
    return NextResponse.json({ review: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save review.' },
      { status: 500 }
    );
  }
}
