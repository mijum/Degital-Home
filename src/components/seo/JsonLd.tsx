import React from 'react';
import {
  buildHomeJsonLdGraph,
  buildProductDetailJsonLdGraph,
  getCanonicalBaseUrl,
  serializeSafeJsonLd,
} from '@/lib/seo-jsonld';

export {
  buildHomeJsonLdGraph,
  buildProductDetailJsonLdGraph,
  getCanonicalBaseUrl,
  serializeSafeJsonLd,
};

export function JsonLd({
  data,
  id,
}: {
  data: Record<string, unknown> | Array<Record<string, unknown>>;
  id?: string;
}) {
  return (
    <script
      id={id}
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serializeSafeJsonLd(data),
      }}
    />
  );
}
