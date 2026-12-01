import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { upsertFaqRecord } from '../../../../../backend/lib/cms-store';
import { getAdminSession } from '@/lib/cms';
import type { FaqItem } from '@/types/store';

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const payload = (await request.json()) as FaqItem;
    if (!payload.question?.trim() || !payload.answer?.trim()) {
      return NextResponse.json(
        { error: 'Question and answer are required.' },
        { status: 400 }
      );
    }

    const saved = await upsertFaqRecord(
      {
        id: payload.id?.trim() || `faq_${Date.now()}`,
        question: payload.question.trim(),
        answer: payload.answer.trim(),
        sort_order: Number(payload.sort_order) || 1,
        is_active: payload.is_active ?? true,
      },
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
