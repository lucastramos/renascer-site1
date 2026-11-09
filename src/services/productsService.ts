import { supabase } from '../lib/supabase';
import type { Category, Product } from '../types';

export type ProductInput = Pick<
  Product,
  'name' | 'category' | 'description' | 'pricing_type' | 'price_per_m2' | 'active'
> & { reseller_price_per_m2?: number | null };

// Colunas públicas (o preço de revendedor NÃO é lido daqui — ver 007_esconder_preco_revendedor.sql)
const PUBLIC_COLUMNS = 'id, name, category, description, pricing_type, price_per_m2, active, created_at, updated_at';

/**
 * Preço de revendedor por produto. Só responde ao proprietário e a revendedores
 * aprovados; para os demais vem vazio. Retorna null se não deu para consultar.
 */
async function fetchResellerPrices(): Promise<Map<string, number | null> | null> {
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return null; // visitante: nunca recebe preço de revendedor

  const rpc = await supabase.rpc('get_reseller_prices');
  if (!rpc.error) {
    const rows = (rpc.data ?? []) as { id: string; reseller_price_per_m2: number | null }[];
    return new Map(rows.map((r) => [r.id, r.reseller_price_per_m2 == null ? null : Number(r.reseller_price_per_m2)]));
  }
  // Banco ainda sem o 007: lê a coluna como antes (o 004 já precisa ter sido rodado)
  const legacy = await supabase.from('products').select('id, reseller_price_per_m2');
  if (legacy.error) return null;
  const rows = (legacy.data ?? []) as { id: string; reseller_price_per_m2: number | null }[];
  return new Map(rows.map((r) => [r.id, r.reseller_price_per_m2 == null ? null : Number(r.reseller_price_per_m2)]));
}

export async function listProducts(opts: { category?: Category; includeInactive?: boolean } = {}) {
  let query = supabase.from('products').select(PUBLIC_COLUMNS).order('name');
  if (opts.category) query = query.eq('category', opts.category);
  if (!opts.includeInactive) query = query.eq('active', true);
  const [{ data, error }, prices] = await Promise.all([query, fetchResellerPrices()]);
  if (error) throw error;
  const products = (data ?? []) as unknown as Product[];
  if (!prices) return products;
  return products.map((p) => ({ ...p, reseller_price_per_m2: prices.get(p.id) ?? null }));
}

export async function createProduct(input: ProductInput) {
  const { error } = await supabase.from('products').insert(input);
  if (error) throw error;
}

export async function updateProduct(id: string, input: Partial<ProductInput>) {
  const { error } = await supabase.from('products').update(input).eq('id', id);
  if (error) throw error;
}
