import 'server-only';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIR } from '@backend/lib/upload-security';

/** One picture in the admin media library: an upload, or an artwork file shipped in `public/`. */
export interface MediaAssetItem {
  filename: string;
  url: string;
  sizeBytes: number;
  createdAt: string;
  source: 'upload' | 'builtin';
}

const BUILTIN_BRANDS = [
  'netflix.svg',
  'chatgpt.svg',
  'gemini.svg',
  'claude.svg',
  'spotify.svg',
  'crunchyroll.svg',
  'prime.svg',
];

const BUILTIN_PRODUCT_BANNERS = [
  'netflix-banner.png',
  'chatgpt-banner.png',
  'gemini-banner.png',
  'claude-banner.png',
  'spotify-banner.png',
  'crunchyroll-banner.png',
  'prime-banner.png',
];

/** Uploads (newest first), then the built-in banners, then the built-in brand logos. */
export async function listAllMediaAssets(): Promise<MediaAssetItem[]> {
  const uploaded: MediaAssetItem[] = [];
  try {
    const entries = await fs.readdir(UPLOADS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!/^[a-zA-Z0-9_-]{1,90}\.(png|jpg|webp|gif|svg)$/.test(entry.name)) {
        continue;
      }
      const stat = await fs.stat(path.join(UPLOADS_DIR, entry.name));
      uploaded.push({
        filename: entry.name,
        url: `/api/uploads/${entry.name}`,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
        source: 'upload',
      });
    }
    uploaded.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    // Directory not created yet
  }

  const builtinBanners: MediaAssetItem[] = BUILTIN_PRODUCT_BANNERS.map(
    (name) => ({
      filename: name,
      url: `/products/${name}`,
      sizeBytes: 0,
      createdAt: '2026-01-02T00:00:00Z',
      source: 'builtin',
    })
  );

  const builtinBrands: MediaAssetItem[] = BUILTIN_BRANDS.map((name) => ({
    filename: name,
    url: `/brands/${name}`,
    sizeBytes: 0,
    createdAt: '2026-01-01T00:00:00Z',
    source: 'builtin',
  }));

  return [...uploaded, ...builtinBanners, ...builtinBrands];
}
