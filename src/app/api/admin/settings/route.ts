import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  readAdminCmsSnapshot,
  saveSiteSettingsRecord,
} from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import {
  isPlainObject,
  stripPrototypePollutionKeys,
  validateSiteSettingsInput,
} from '../../../../../backend/lib/validation';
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

  if (!isPlainObject(rawBody)) {
    return NextResponse.json(
      { error: 'Site settings payload must be a JSON object.' },
      { status: 400 }
    );
  }

  let currentSettings = DEFAULT_SITE_SETTINGS;
  try {
    const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
    currentSettings = data.site_settings;
  } catch {
    return NextResponse.json(
      { error: 'Failed to load current site settings.' },
      { status: 500 }
    );
  }

  const safeBody = stripPrototypePollutionKeys(rawBody);
  const mergedPayload = {
    ...currentSettings,
    ...safeBody,
  };

  const validated = validateSiteSettingsInput(
    mergedPayload,
    DEFAULT_SITE_SETTINGS
  );
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const saved = await saveSiteSettingsRecord(
      validated.data,
      session.supabaseAccessToken
    );

    revalidateTag(CMS_CACHE_TAGS.settings, { expire: 0 });
    revalidateTag(CMS_CACHE_TAGS.all, { expire: 0 });
    revalidatePath('/');
    revalidatePath('/', 'layout');
    revalidatePath('/why-us');
    return NextResponse.json({ site_settings: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save site settings.' },
      { status: 500 }
    );
  }
}
