import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { verifySameOrigin } from './csrf';
import { consumeRateLimit, extractClientIp } from './rate-limit';
import { requireAdminSession } from './admin-session';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB strict ceiling
export const UPLOADS_DIR = path.resolve(
  process.cwd(),
  'backend',
  'data',
  'uploads'
);

export type AllowedUploadExt = 'png' | 'jpg' | 'webp' | 'gif' | 'svg';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

const FORBIDDEN_EXTENSIONS = new Set([
  'html',
  'htm',
  'xhtml',
  'shtml',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'php',
  'phtml',
  'php3',
  'php4',
  'php5',
  'phar',
  'exe',
  'dll',
  'so',
  'dylib',
  'bat',
  'cmd',
  'com',
  'msi',
  'scr',
  'vbs',
  'vbe',
  'wsf',
  'sh',
  'bash',
  'zsh',
  'ps1',
  'psm1',
  'py',
  'pyc',
  'rb',
  'pl',
  'cgi',
  'jsp',
  'jspx',
  'asp',
  'aspx',
  'cer',
  'asa',
  'jar',
  'war',
  'wasm',
  'swf',
  'xml',
  'xsl',
  'xslt',
  'hta',
]);

const ALLOWED_FINAL_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
]);

export function validateUploadFilename(rawName: string): {
  ok: true;
  finalExt: string;
} | {
  ok: false;
  error: string;
} {
  if (!rawName || typeof rawName !== 'string') {
    return { ok: false, error: 'Missing upload filename.' };
  }
  if (/[\u0000-\u001f\u007f]/.test(rawName)) {
    return { ok: false, error: 'Filename contains invalid control characters.' };
  }
  if (
    rawName.includes('..') ||
    rawName.includes('/') ||
    rawName.includes('\\') ||
    rawName.startsWith('.')
  ) {
    return {
      ok: false,
      error: 'Invalid filename: path traversal sequences are forbidden.',
    };
  }

  const trimmed = rawName.trim();
  if (trimmed.length > 180) {
    return { ok: false, error: 'Filename is too long.' };
  }

  const segments = trimmed.split('.');
  if (segments.length < 2) {
    return { ok: false, error: 'File must have an image extension.' };
  }

  // Reject double extensions containing executable, script, or markup extensions
  for (let i = 1; i < segments.length; i += 1) {
    const ext = segments[i].toLowerCase();
    if (!ext || FORBIDDEN_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: `Forbidden or dangerous file extension ".${ext}".`,
      };
    }
    if (i < segments.length - 1 && ALLOWED_FINAL_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: 'Double extensions are not permitted.',
      };
    }
  }

  const finalExt = segments[segments.length - 1].toLowerCase();
  if (!ALLOWED_FINAL_EXTENSIONS.has(finalExt)) {
    return {
      ok: false,
      error:
        'Unsupported file extension. Allowed: .png, .jpg, .jpeg, .webp, .gif, .svg.',
    };
  }

  return { ok: true, finalExt };
}

export function sanitizeAndValidateSvg(buf: Buffer): Buffer | null {
  if (buf.length > 512 * 1024) {
    // Cap SVG files at 512 KB to prevent XML bomb / billion laughs payloads
    return null;
  }
  const text = buf.toString('utf8').trim();
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) {
    return null;
  }

  const hasSvgRoot =
    /^(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text) && /<\/svg>\s*$/i.test(text);
  if (!hasSvgRoot) {
    return null;
  }

  // Reject XXE, scripts, embedded objects, active elements, event handlers, javascript:/data: URIs, or external URLs
  const dangerousSvgPattern =
    /<!DOCTYPE\b|<!ENTITY\b|<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|<applet\b|<meta\b|<link\b|<base\b|<audio\b|<video\b|<animate\w*\b|<set\b|\bon[a-z]+\s*=|javascript\s*:|vbscript\s*:|data\s*:\s*(?!image\/(?:png|jpeg|webp);base64,)|(?:xlink:href|href)\s*=\s*["']\s*(?:https?:|\/\/)/i;

  if (dangerousSvgPattern.test(text)) {
    return null;
  }

  if (/@import\b|expression\s*\(|url\s*\(\s*["']?\s*(?:https?:|\/\/|javascript:|data:)/i.test(text)) {
    return null;
  }

  return Buffer.from(text, 'utf8');
}

export function detectAndVerifyImageBytes(
  buf: Buffer,
  declaredMime: string,
  originalFilename: string
): {
  ok: true;
  ext: AllowedUploadExt;
  mime: string;
  cleanBuffer: Buffer;
} | {
  ok: false;
  error: string;
} {
  const nameCheck = validateUploadFilename(originalFilename);
  if (!nameCheck.ok) {
    return nameCheck;
  }

  const normalizedMime = declaredMime.trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return {
      ok: false,
      error:
        'Unsupported MIME type. Allowed: image/png, image/jpeg, image/webp, image/gif, image/svg+xml.',
    };
  }

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    if (normalizedMime !== 'image/png' || nameCheck.finalExt !== 'png') {
      return {
        ok: false,
        error: 'File content (PNG) does not match declared MIME type or extension.',
      };
    }
    return { ok: true, ext: 'png', mime: 'image/png', cleanBuffer: buf };
  }

  // JPEG magic bytes: FF D8 FF
  if (
    buf.length >= 4 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    if (
      normalizedMime !== 'image/jpeg' ||
      (nameCheck.finalExt !== 'jpg' && nameCheck.finalExt !== 'jpeg')
    ) {
      return {
        ok: false,
        error: 'File content (JPEG) does not match declared MIME type or extension.',
      };
    }
    return { ok: true, ext: 'jpg', mime: 'image/jpeg', cleanBuffer: buf };
  }

  // WebP magic bytes: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    if (normalizedMime !== 'image/webp' || nameCheck.finalExt !== 'webp') {
      return {
        ok: false,
        error: 'File content (WebP) does not match declared MIME type or extension.',
      };
    }
    return { ok: true, ext: 'webp', mime: 'image/webp', cleanBuffer: buf };
  }

  // GIF magic bytes: GIF87a / GIF89a
  if (
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString('ascii') === 'GIF87a' ||
      buf.subarray(0, 6).toString('ascii') === 'GIF89a')
  ) {
    if (normalizedMime !== 'image/gif' || nameCheck.finalExt !== 'gif') {
      return {
        ok: false,
        error: 'File content (GIF) does not match declared MIME type or extension.',
      };
    }
    return { ok: true, ext: 'gif', mime: 'image/gif', cleanBuffer: buf };
  }

  // Sanitized SVG
  if (normalizedMime === 'image/svg+xml' && nameCheck.finalExt === 'svg') {
    const cleanSvg = sanitizeAndValidateSvg(buf);
    if (!cleanSvg) {
      return {
        ok: false,
        error: 'Rejected unsafe or malformed SVG payload.',
      };
    }
    return {
      ok: true,
      ext: 'svg',
      mime: 'image/svg+xml',
      cleanBuffer: cleanSvg,
    };
  }

  return {
    ok: false,
    error:
      'File magic bytes do not match a valid PNG, JPEG, WebP, GIF, or clean SVG image.',
  };
}

export function resolveContainedUploadPath(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]{1,90}\.(png|jpg|webp|gif|svg)$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  const relative = path.relative(UPLOADS_DIR, resolved);
  if (
    !relative ||
    relative.startsWith('..') ||
    path.isAbsolute(relative) ||
    relative.includes(path.sep)
  ) {
    return null;
  }
  return resolved;
}

export async function handleProtectedMediaUpload(
  request: Request
): Promise<NextResponse> {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const { errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('admin-media-upload', ip, 20, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Upload rate limit exceeded. Please wait before uploading more files.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 60) },
      }
    );
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_UPLOAD_BYTES + 64 * 1024) {
      return NextResponse.json(
        { error: 'File exceeds the maximum allowed size of 5 MB.' },
        { status: 400 }
      );
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Invalid multipart form payload.' },
      { status: 400 }
    );
  }

  const rawKind = formData.get('kind');
  const kind = rawKind === 'thumbnail' ? 'thumbnail' : 'icon';
  const fileEntry = formData.get('file');

  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: 'Please select an image file to upload.' },
      { status: 400 }
    );
  }

  if (fileEntry.size <= 0) {
    return NextResponse.json(
      { error: 'Uploaded file cannot be empty.' },
      { status: 400 }
    );
  }

  if (fileEntry.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'Image exceeds the maximum allowed size of 5 MB.' },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await fileEntry.arrayBuffer());
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'Image exceeds the maximum allowed size of 5 MB.' },
      { status: 400 }
    );
  }

  const verified = detectAndVerifyImageBytes(
    buffer,
    fileEntry.type,
    fileEntry.name
  );

  if (!verified.ok) {
    return NextResponse.json({ error: verified.error }, { status: 400 });
  }

  const filename = `${kind}-${randomUUID()}.${verified.ext}`;
  const targetPath = resolveContainedUploadPath(filename);
  if (!targetPath) {
    return NextResponse.json(
      { error: 'Invalid generated upload destination.' },
      { status: 500 }
    );
  }

  try {
    await fs.mkdir(UPLOADS_DIR, { recursive: true, mode: 0o755 });
    await fs.writeFile(targetPath, verified.cleanBuffer, {
      mode: 0o644,
    });
    return NextResponse.json({
      url: `/api/uploads/${filename}`,
      filename,
      mime: verified.mime,
      sizeBytes: verified.cleanBuffer.length,
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to store uploaded image.' },
      { status: 500 }
    );
  }
}
