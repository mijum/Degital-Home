import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { deleteReviewRecord } from '../../../../../../backend/lib/cms-store';
import { getAdminSession } from '@/lib/cms';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  await deleteReviewRecord(id, session.supabaseAccessToken);
  revalidatePath('/', 'layout');

  return NextResponse.json({ ok: true });
}
