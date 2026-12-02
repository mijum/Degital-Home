import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { upsertFaqRecord } from '../../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { validateFaqInput } from '../../../../../backend/lib/validation';
import { requireAdminSession } from '@/lib/cms';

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

  const validated = validateFaqInput(rawBody);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const saved = await upsertFaqRecord(
      validated.data,
      session.supabaseAccessToken
    );

    revalidatePath('/', 'layout');
    return NextResponse.json({ faq: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save FAQ.' },
      { status: 400 }
    );
  }
}
