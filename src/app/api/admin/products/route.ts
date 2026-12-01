import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  readAdminCmsSnapshot,
  upsertProductRecord,
} from '../../../../../backend/lib/cms-store';
import { getAdminSession } from '@/lib/cms';
import type { Product } from '@/types/store';

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { data, source } = await readAdminCmsSnapshot(
    session.supabaseAccessToken
  );
  return NextResponse.json({ products: data.products, source });
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const payload = (await request.json()) as Product;
    if (!payload.name?.trim() || !payload.slug?.trim()) {
      return NextResponse.json(
        { error: 'Product name and slug are required.' },
        { status: 400 }
      );
    }

    const saved = await upsertProductRecord(
      {
        ...payload,
        id: payload.id?.trim() || `prod_${Date.now()}`,
        slug: payload.slug.trim().toLowerCase().replace(/\s+/g, '-'),
      },
      session.supabaseAccessToken
    );

    revalidatePath('/', 'layout');
    revalidatePath('/products');
    revalidatePath(`/products/${saved.slug}`);

    return NextResponse.json({ product: saved });
  } catch {
    return NextResponse.json(
      { error: 'Failed to save product.' },
      { status: 400 }
    );
  }
}
