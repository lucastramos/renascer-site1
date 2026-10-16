import { round } from '../lib/pricing';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types';

export interface CustomerRow extends Profile {
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  
}

export async function listCustomers(): Promise<CustomerRow[]> {
  const [profilesRes, ordersRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('role', 'cliente').order('created_at', { ascending: false }),
    supabase.from('orders').select('customer_id, total, status, created_at'),
  ]);
  if (profilesRes.error) throw profilesRes.error;
  if (ordersRes.error) throw ordersRes.error;

  const stats = new Map<string, { count: number; total: number; last: string | null }>();
  for (const o of ordersRes.data ?? []) {
    const s = stats.get(o.customer_id) ?? { count: 0, total: 0, last: null };
    s.count += 1;
    if (o.status !== 'Cancelado') s.total = round(s.total + Number(o.total));
    if (!s.last || o.created_at > s.last) s.last = o.created_at;
    stats.set(o.customer_id, s);
  }

  return ((profilesRes.data ?? []) as Profile[]).map((p) => {
    const s = stats.get(p.id);
    return { ...p, ordersCount: s?.count ?? 0, totalSpent: s?.total ?? 0, lastOrderAt: s?.last ?? null };
  });
}
