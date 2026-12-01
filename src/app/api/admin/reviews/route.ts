import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { upsertReviewRecord } from '../../../../../backend/lib/cms-store';
import { getAdminSession } from '@/lib/cms';
import type { Review } from '@/types/store';

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const payload = (await request.json()) as Review;
    if (!payload.customer_name?.trim() || !payload.comment?.trim()) {
      return NextResponse.json(
        { error: 'Customer name and review comment are required.' },
        { status: 400 }
      );
    }

    const name = payload.customer_name.trim();
    const parts = name.split(/\s+/).filter(Boolean);
    const computedInitials =
      payload.initials?.trim() ||
      parts
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') ||
      'DH';

    const saved = await upsertReviewRecord(
      {
        ...payload,
        id: payload.id?.trim() || `rev_${Date.now()}`,
        customer_name: name,
        initials: computedInitials.slice(0, 3),
        city: payload.city?.trim() || 'Dhaka',
        rating: payload.rating === 4 ? 4 : 5,
        plan_tag: payload.plan_tag?.trim() || 'Digital Home Subscriber',
        product_slug: payload.product_slug?.trim() || 'netflix-premium',
        comment: payload.comment.trim(),
        verified: payload.verified ?? true,
        avatar_gradient:
          payload.avatar_gradient || 'from-indigo-500 to-violet-600',
        created_at: payload.created_at || new Date().toISOString(),
      },
      session.supabaseAccessToken
    );

    revalidatePath('/', 'layout');
    return NextResponse.json({ review: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save review.' },
      { status: 400 }
    );
  }
}
