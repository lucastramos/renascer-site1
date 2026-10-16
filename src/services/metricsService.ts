import { CATEGORY_LABEL } from '../lib/categories';
import { eachDay, shortLabel, toInputDate } from '../lib/dates';
import { round } from '../lib/pricing';
import { supabase } from '../lib/supabase';
import { ORDER_STATUSES, type Category, type Order, type OrderStatus } from '../types';

/** Pedidos de um intervalo com os itens necessários para as métricas. */
export async function fetchOrdersForMetrics(from: Date, to: Date) {
  const { data, error } = await supabase
    .from('orders')
    .select('id, code, status, total, has_pending_quote, created_at, order_items(product_name, category, quantity, subtotal)')
    .gte('created_at', from.toISOString())
    .lte('created_at', to.toISOString())
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as Order[];
}

/** Pedidos cancelados não contam como faturamento. */
const isRevenue = (o: Order) => o.status !== 'Cancelado';

export function revenueBetween(orders: Order[], from: Date, to: Date) {
  return round(
    orders
      .filter((o) => isRevenue(o) && new Date(o.created_at) >= from && new Date(o.created_at) <= to)
      .reduce((sum, o) => sum + Number(o.total), 0),
  );
}

export interface Metrics {
  revenue: number;
  orders: number;
  canceled: number;
  ticket: number;
  pendingQuotes: number;
  daily: { label: string; faturamento: number; pedidos: number }[];
  byCategory: { categoria: string; faturamento: number }[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  byStatus: { status: OrderStatus; total: number }[];
}

export function computeMetrics(orders: Order[], from: Date, to: Date): Metrics {
  const valid = orders.filter(isRevenue);
  const revenue = round(valid.reduce((s, o) => s + Number(o.total), 0));

  const dayMap = new Map<string, { faturamento: number; pedidos: number }>();
  for (const d of eachDay(from, to)) dayMap.set(toInputDate(d), { faturamento: 0, pedidos: 0 });
  for (const o of valid) {
    const entry = dayMap.get(toInputDate(new Date(o.created_at)));
    if (entry) {
      entry.faturamento = round(entry.faturamento + Number(o.total));
      entry.pedidos += 1;
    }
  }
  const daily = eachDay(from, to).map((d) => ({ label: shortLabel(d), ...dayMap.get(toInputDate(d))! }));

  const catMap: Record<Category, number> = { banner: 0, adesivo: 0, impressao_3d: 0 };
  const prodMap = new Map<string, { quantity: number; revenue: number }>();
  for (const o of valid) {
    for (const item of o.order_items ?? []) {
      const sub = Number(item.subtotal ?? 0);
      if (item.category in catMap) catMap[item.category] = round(catMap[item.category] + sub);
      const p = prodMap.get(item.product_name) ?? { quantity: 0, revenue: 0 };
      p.quantity += item.quantity;
      p.revenue = round(p.revenue + sub);
      prodMap.set(item.product_name, p);
    }
  }

  return {
    revenue,
    orders: valid.length,
    canceled: orders.length - valid.length,
    ticket: valid.length ? round(revenue / valid.length) : 0,
    pendingQuotes: valid.filter((o) => o.has_pending_quote).length,
    daily,
    byCategory: (Object.keys(catMap) as Category[]).map((c) => ({
      categoria: CATEGORY_LABEL[c],
      faturamento: catMap[c],
    })),
    topProducts: [...prodMap.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity)
      .slice(0, 5),
    byStatus: ORDER_STATUSES.map((s) => ({ status: s, total: orders.filter((o) => o.status === s).length })),
  };
}
