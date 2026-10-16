import { endOfDay, parseInputDate, startOfDay } from '../lib/dates';
import { supabase } from '../lib/supabase';
import type {
  CartItem,
  DeliveryMethod,
  Order,
  OrderStatus,
  PaymentStatus,
  StatusHistoryEntry,
} from '../types';

const FULL_SELECT = '*, order_items(*), profiles(full_name, email, phone)';
const LIST_SELECT =
  '*, order_items(id, product_name, category, quantity, subtotal), profiles(full_name, email, phone)';

export interface CreateOrderInput {
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string;
  notes: string;
  items: CartItem[];
}

/** Cria o pedido via RPC: o banco valida os itens e calcula os preços. */
export async function createOrder(input: CreateOrderInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_order', {
    p_delivery_method: input.deliveryMethod,
    p_delivery_address: input.deliveryAddress,
    p_notes: input.notes,
    p_items: input.items.map((i) => ({
      product_id: i.product.id,
      width_m: i.width_m,
      height_m: i.height_m,
      quantity: i.quantity,
      notes: i.notes,
      file_path: i.file_path,
      file_name: i.file_name,
    })),
  });
  if (error) throw error;
  return data as string;
}

export async function listMyOrders(userId: string) {
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(id, product_name, quantity, subtotal)')
    .eq('customer_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Order[];
}

export async function getOrder(id: string) {
  const { data, error } = await supabase.from('orders').select(FULL_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Order | null;
}

export async function getOrderHistory(orderId: string) {
  const { data, error } = await supabase
    .from('order_status_history')
    .select('*')
    .eq('order_id', orderId)
    .order('changed_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as StatusHistoryEntry[];
}

export async function cancelMyOrder(orderId: string) {
  const { error } = await supabase.rpc('cancel_order', { p_order_id: orderId });
  if (error) throw error;
}

// ---------- Admin ----------

export interface OrderFilters {
  status?: OrderStatus | '';
  from?: string; // YYYY-MM-DD
  to?: string;
}

export async function listOrders(filters: OrderFilters = {}) {
  let query = supabase.from('orders').select(LIST_SELECT).order('created_at', { ascending: false }).limit(500);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.from) query = query.gte('created_at', startOfDay(parseInputDate(filters.from)).toISOString());
  if (filters.to) query = query.lte('created_at', endOfDay(parseInputDate(filters.to)).toISOString());
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Order[];
}

export async function updateOrder(
  id: string,
  patch: Partial<{ status: OrderStatus; payment_status: PaymentStatus }>,
) {
  const { error } = await supabase.from('orders').update(patch).eq('id', id);
  if (error) throw error;
}

/** Define (ou limpa) o valor de um item "Sob orçamento". O total é recalculado no banco. */
export async function setItemSubtotal(itemId: string, subtotal: number | null) {
  const { error } = await supabase.from('order_items').update({ subtotal }).eq('id', itemId);
  if (error) throw error;
}
