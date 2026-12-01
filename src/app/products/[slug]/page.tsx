import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ProductDetailClient } from '@/components/products/ProductDetailClient';
import { PRODUCTS, findProductBySlug } from '@/data/products';
import { getStorefrontData } from '@/lib/cms';

export function generateStaticParams() {
  return PRODUCTS.map((product) => ({
    slug: product.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = findProductBySlug(slug);

  return {
    title: product
      ? `${product.name} | Digital Home`
      : 'Plan Not Found | Digital Home',
    description: product?.description,
  };
}

async function ProductDetailLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { products, siteSettings } = await getStorefrontData();
  const product = findProductBySlug(slug, products);

  if (!product) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="glass-card glass-float rounded-3xl p-8 text-center sm:p-12">
          <h1 className="theme-text-primary text-2xl font-extrabold sm:text-3xl">
            Subscription Not Found
          </h1>
          <p className="theme-text-secondary mt-2 text-sm font-medium">
            We couldn&apos;t find a plan matching &ldquo;{slug}&rdquo;.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-bold text-white shadow-md"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Browse All Subscriptions
          </Link>
        </div>
      </section>
    );
  }

  return (
    <ProductDetailClient
      key={product.id}
      product={product}
      siteSettings={siteSettings}
    />
  );
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="glass-card rounded-3xl p-10">
            <div className="h-6 w-48 animate-pulse rounded-full bg-slate-400/20" />
            <div className="mt-4 h-10 w-80 animate-pulse rounded-2xl bg-slate-400/20" />
          </div>
        </div>
      }
    >
      <ProductDetailLoader params={params} />
    </Suspense>
  );
}
