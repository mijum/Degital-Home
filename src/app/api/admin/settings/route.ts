import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { saveSiteSettingsRecord } from '../../../../../backend/lib/cms-store';
import { getAdminSession } from '@/lib/cms';
import type { SiteSettings } from '@/types/store';

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const payload = (await request.json()) as SiteSettings;
    if (!payload.hero_headline?.trim()) {
      return NextResponse.json(
        { error: 'Hero headline is required.' },
        { status: 400 }
      );
    }

    const saved = await saveSiteSettingsRecord(
      payload,
      session.supabaseAccessToken
    );

    revalidatePath('/', 'layout');
    return NextResponse.json({ site_settings: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save site settings.' },
      { status: 400 }
    );
  }
}
