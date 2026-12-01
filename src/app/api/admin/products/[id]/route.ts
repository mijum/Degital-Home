import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  deleteProductRecord,
  readAdminCmsSnapshot,
  upsertProductRecord,
} from '../../../../../../backend/lib/cms-store';
import { getAdminSession } from '@/lib/cms';
import type { Product } from '@/types/store';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const patch = (await request.json()) as Partial<Product>;
  const { data } = await readAdminCmsSnapshot(session.supabaseAccessToken);
  const existing = data.products.find((p) => p.id === id);

  if (!existing) {
    return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
  }

  const saved = await upsertProductRecord(
    { ...existing, ...patch, id },
    session.supabaseAccessToken
  );

  revalidatePath('/', 'layout');
  revalidatePath('/products');
  revalidatePath(`/products/${saved.slug}`);

  return NextResponse.json({ product: saved });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  await deleteProductRecord(id, session.supabaseAccessToken);
  revalidatePath('/', 'layout');
  revalidatePath('/products');

  return NextResponse.json({ ok: true });
}
