import { supabase } from '../lib/supabase';

export const CATALOG_BUCKET = 'catalogo';
export const MAX_CATALOG_PHOTOS = 8;

export interface CatalogItem {
  id: string;
  name: string;
  description: string | null;
  price_from: number | null;
  images: string[];
  active: boolean;
  sort_order: number;
  created_at: string;
}

export type CatalogInput = Pick<CatalogItem, 'name' | 'description' | 'price_from' | 'images' | 'active' | 'sort_order'>;

/** O catálogo ainda não foi criado no banco (falta rodar o 005). */
export function isMissingCatalogTable(error: unknown) {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === '42P01' || e?.code === 'PGRST205' || /catalog_items/.test(e?.message ?? '');
}

export async function listCatalog(opts: { includeInactive?: boolean } = {}) {
  let query = supabase
    .from('catalog_items')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  // Na vitrine só entram peças ativas e com Valor definido pelo proprietário
  if (!opts.includeInactive) query = query.eq('active', true).not('price_from', 'is', null);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as CatalogItem[];
}

export async function createCatalogItem(input: CatalogInput): Promise<string> {
  const { data, error } = await supabase.from('catalog_items').insert(input).select('id').single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updateCatalogItem(id: string, input: Partial<CatalogInput>) {
  const { error } = await supabase.from('catalog_items').update(input).eq('id', id);
  if (error) throw error;
}

export async function deleteCatalogItem(item: CatalogItem) {
  const { error } = await supabase.from('catalog_items').delete().eq('id', item.id);
  if (error) throw error;
  if (item.images.length) await removeCatalogPhotos(item.images);
}

export function catalogPhotoUrl(path: string) {
  if (/^https?:\/\//.test(path) || path.startsWith('/')) return path;
  return supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function validateCatalogPhoto(file: File): string | null {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))
    return `"${file.name}" não é uma foto (use JPG, PNG ou WEBP).`;
  if (file.size > 40 * 1024 * 1024) return `"${file.name}" é muito grande (máx. 40 MB).`;
  return null;
}

/**
 * Reduz a foto no navegador (lado maior 1600 px, JPEG) antes de enviar:
 * fica leve para o cliente abrir no celular e economiza espaço no Supabase.
 */
export async function resizePhoto(file: File, maxSide = 1600, quality = 0.85): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  } catch {
    throw new Error(`Não foi possível ler "${file.name}". Tente salvar a foto como JPG.`);
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não conseguiu processar a foto.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao converter a foto.'))), 'image/jpeg', quality),
  );
}

export async function uploadCatalogPhoto(file: File): Promise<string> {
  const blob = await resizePhoto(file);
  const path = `pecas/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(CATALOG_BUCKET)
    .upload(path, blob, { upsert: false, contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return path;
}

export async function removeCatalogPhotos(paths: string[]) {
  const own = paths.filter((p) => !/^https?:\/\//.test(p) && !p.startsWith('/'));
  if (own.length) await supabase.storage.from(CATALOG_BUCKET).remove(own);
}

// ---------------------------------------------------------------------
// Preço por quantidade (qualquer cliente): "a partir de N un. → R$ X cada".
// As faixas ficam na tabela catalog_reseller_prices (nome antigo, de quando
// era só para revendedor — ver supabase/013_preco_por_quantidade.sql).
// ---------------------------------------------------------------------
export interface QuantityTier {
  min_qty: number;
  unit_price: number;
}

/** Faixas por peça (id → faixas em ordem de quantidade). */
export async function listQuantityTiers(): Promise<Record<string, QuantityTier[]>> {
  const { data, error } = await supabase
    .from('catalog_reseller_prices')
    .select('item_id, min_qty, unit_price')
    .order('min_qty', { ascending: true });
  if (error) throw error;
  const map: Record<string, QuantityTier[]> = {};
  for (const r of (data ?? []) as { item_id: string; min_qty: number; unit_price: number }[]) {
    (map[r.item_id] ??= []).push({ min_qty: Number(r.min_qty), unit_price: Number(r.unit_price) });
  }
  return map;
}

/** Substitui todas as faixas de uma peça. */
export async function saveQuantityTiers(itemId: string, tiers: QuantityTier[]) {
  const del = await supabase.from('catalog_reseller_prices').delete().eq('item_id', itemId);
  if (del.error) throw del.error;
  if (tiers.length === 0) return;
  const { error } = await supabase
    .from('catalog_reseller_prices')
    .insert(tiers.map((t) => ({ item_id: itemId, min_qty: t.min_qty, unit_price: t.unit_price })));
  if (error) throw error;
}
