import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { updateOrderStatusRecord } from '../../../../../../backend/lib/cms-store';
import { getAdminSession } from '@/lib/cms';
import type { OrderStatus } from '@/types/store';

const ALLOWED_STATUSES: OrderStatus[] = ['pending', 'delivered', 'cancelled'];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const body = (await request.json()) as { status?: OrderStatus };

  if (!body.status || !ALLOWED_STATUSES.includes(body.status)) {
    return NextResponse.json(
      { error: 'Invalid order status.' },
      { status: 400 }
    );
  }

  const updated = await updateOrderStatusRecord(
    id,
    body.status,
    session.supabaseAccessToken
  );

  if (!updated) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  revalidatePath('/admin');
  revalidatePath('/admin/orders');

  return NextResponse.json({ order: updated });
}
