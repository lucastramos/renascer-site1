import { supabase } from '../lib/supabase';
import type { Category, Product } from '../types';

export type ProductInput = Pick<
  Product,
  'name' | 'category' | 'description' | 'pricing_type' | 'price_per_m2' | 'active'
>;

// Colunas públicas do produto
const PUBLIC_COLUMNS = 'id, name, category, description, pricing_type, price_per_m2, active, created_at, updated_at';

export async function listProducts(opts: { category?: Category; includeInactive?: boolean } = {}) {
  let query = supabase.from('products').select(PUBLIC_COLUMNS).order('name');
  if (opts.category) query = query.eq('category', opts.category);
  if (!opts.includeInactive) query = query.eq('active', true);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as Product[];
}

export async function createProduct(input: ProductInput) {
  const { error } = await supabase.from('products').insert(input);
  if (error) throw error;
}

export async function updateProduct(id: string, input: Partial<ProductInput>) {
  const { error } = await supabase.from('products').update(input).eq('id', id);
  if (error) throw error;
}
