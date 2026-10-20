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

// ---------------------------------------------------------------------
// Comprovantes de pagamento
// ---------------------------------------------------------------------

export const PROOF_BUCKET = 'comprovantes';
export const PROOF_MAX_MB = 10;
export const PROOF_ACCEPT = '.pdf,.png,.jpg,.jpeg';
const PROOF_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

export function validateProofFile(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!PROOF_TYPES[ext]) return 'Envie o comprovante em PDF, PNG ou JPG.';
  if (file.size > PROOF_MAX_MB * 1024 * 1024) return `O comprovante deve ter no máximo ${PROOF_MAX_MB} MB.`;
  return null;
}

/** Envia o comprovante para o bucket privado, na pasta do cliente. */
export async function uploadProof(userId: string, orderId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
  const path = `${userId}/${orderId}-${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(PROOF_BUCKET)
    .upload(path, file, { upsert: false, contentType: PROOF_TYPES[ext] ?? file.type });
  if (error) throw error;
  return path;
}

/** Link temporário (10 min) para visualizar o comprovante no navegador. */
export async function getProofUrl(path: string) {
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}
