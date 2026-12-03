import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { saveSiteSettingsRecord } from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { validateSiteSettingsInput } from '../../../../../backend/lib/validation';
import { DEFAULT_SITE_SETTINGS } from '@/data/products';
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

  const validated = validateSiteSettingsInput(rawBody, DEFAULT_SITE_SETTINGS);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const saved = await saveSiteSettingsRecord(
      validated.data,
      session.supabaseAccessToken
    );

    revalidateTag(CMS_CACHE_TAGS.settings, 'max');
    revalidateTag(CMS_CACHE_TAGS.all, 'max');
    revalidatePath('/', 'layout');
    return NextResponse.json({ site_settings: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save site settings.' },
      { status: 400 }
    );
  }
}
