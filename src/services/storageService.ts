import { supabase } from '../lib/supabase';

export const ART_BUCKET = 'artes';
export const ALLOWED_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'stl'];
export const MAX_FILE_MB = 50;
export const ACCEPT_ATTR = '.pdf,.png,.jpg,.jpeg,.stl';

export function validateArtFile(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXTENSIONS.includes(ext)) return 'Formato não aceito. Envie PDF, PNG, JPG ou STL.';
  if (file.size > MAX_FILE_MB * 1024 * 1024) return `O arquivo deve ter no máximo ${MAX_FILE_MB} MB.`;
  return null;
}

const sanitize = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(-80);

/** Envia a arte para o bucket privado, na pasta do próprio usuário. */
export async function uploadArt(userId: string, file: File): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}-${sanitize(file.name)}`;
  const { error } = await supabase.storage
    .from(ART_BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
  if (error) throw error;
  return path;
}

/** Remove arte ainda não vinculada a pedido (best effort). */
export async function removeArt(path: string) {
  await supabase.storage.from(ART_BUCKET).remove([path]);
}

/** Link temporário (10 min) para baixar a arte. */
export async function getArtDownloadUrl(path: string, fileName?: string | null) {
  const { data, error } = await supabase.storage
    .from(ART_BUCKET)
    .createSignedUrl(path, 600, { download: fileName || true });
  if (error) throw error;
  return data.signedUrl;
}
