import { supabase } from '../lib/supabase';
import type { Category, Product } from '../types';

export type ProductInput = Pick<
  Product,
  'name' | 'category' | 'description' | 'pricing_type' | 'price_per_m2' | 'active'
> & { reseller_price_per_m2?: number | null };

export async function listProducts(opts: { category?: Category; includeInactive?: boolean } = {}) {
  let query = supabase.from('products').select('*').order('name');
  if (opts.category) query = query.eq('category', opts.category);
  if (!opts.includeInactive) query = query.eq('active', true);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Product[];
}

export async function createProduct(input: ProductInput) {
  const { error } = await supabase.from('products').insert(input);
  if (error) throw error;
}

export async function updateProduct(id: string, input: Partial<ProductInput>) {
  const { error } = await supabase.from('products').update(input).eq('id', id);
  if (error) throw error;
}
