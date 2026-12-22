/** Vercel refuses request bodies over 4.5 MB, so uploads stay below that. Also set on the storage bucket. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const UPLOAD_TOO_LARGE_MESSAGE =
  'This picture is larger than 4 MB. Please make it smaller and try again.';

/** Uploads a picture from the admin panel and returns its address. Throws with a message to show. */
export async function uploadImage(kind: 'icon' | 'thumbnail', file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(UPLOAD_TOO_LARGE_MESSAGE);

  const formData = new FormData();
  formData.append('kind', kind);
  formData.append('file', file);
  let res: Response;
  try {
    res = await fetch('/api/admin/upload', { method: 'POST', body: formData });
  } catch {
    throw new Error('Network error while uploading the picture.');
  }
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !json.url) throw new Error(json.error || 'Failed to upload the picture.');
  return json.url;
}
