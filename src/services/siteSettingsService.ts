import { supabase } from '../lib/supabase';
import { CATALOG_BUCKET, resizePhoto } from './catalogService';

/** slug do quadro → endereço da imagem escolhida. */
export type IndexImages = Record<string, string>;

const INDEX_KEY = 'index_images';

/** Imagens escolhidas para o Índice de produtos (vazio se ainda não escolheu ou falta rodar o 011). */
export async function getIndexImages(): Promise<IndexImages> {
  const { data, error } = await supabase.from('site_settings').select('value').eq('key', INDEX_KEY).maybeSingle();
  if (error) throw error;
  return ((data as { value?: IndexImages } | null)?.value ?? {}) as IndexImages;
}

export async function saveIndexImages(images: IndexImages) {
  const { error } = await supabase
    .from('site_settings')
    .upsert({ key: INDEX_KEY, value: images, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/** Falta rodar o 011 no Supabase. */
export function isMissingSettingsTable(error: unknown) {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === '42P01' || e?.code === 'PGRST205' || /site_settings/.test(e?.message ?? '');
}

/** Envia uma foto do proprietário (recortada 4:3, leve) e devolve o endereço público. */
export async function uploadSiteImage(file: File): Promise<string> {
  const blob = await resizePhoto(file, 1000, 0.82);
  const path = `site/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(CATALOG_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  return supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path).data.publicUrl;
}
