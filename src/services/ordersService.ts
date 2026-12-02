import { endOfDay, parseInputDate, startOfDay } from '../lib/dates';
import { supabase } from '../lib/supabase';
import type { CartItem, DeliveryMethod, Order, OrderStatus, PaymentMethod, PaymentStatus, StatusHistoryEntry } from '../types';

const FULL_SELECT = '*, order_items(*), profiles(full_name, email, phone)';
const LIST_SELECT =
  '*, order_items(id, product_name, category, quantity, subtotal), profiles(full_name, email, phone)';

export interface CreateOrderInput {
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string;
  notes: string;
  items: CartItem[];
  /** Código do cupom já validado (opcional). */
  coupon?: string | null;
  paymentMethod?: PaymentMethod;
  /** Troco para (só dinheiro). */
  changeFor?: number | null;
}

/** Cria o pedido via RPC: o banco valida os itens e calcula os preços. */
export async function createOrder(input: CreateOrderInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_order', {
    p_delivery_method: input.deliveryMethod,
    p_delivery_address: input.deliveryAddress,
    p_notes: input.notes,
    p_items: input.items.map((i) => ({
      ...(i.catalog ? { catalog_item_id: i.catalog.id } : {}),
      product_id: i.product?.id ?? null,
      width_m: i.width_m,
      height_m: i.height_m,
      quantity: i.quantity,
      notes: i.notes,
      file_path: i.file_path,
      file_name: i.file_name,
    })),
    // Só envia os campos novos quando usados: assim o pedido simples (Pix, sem
    // cupom) continua funcionando mesmo antes de rodar os SQL 008 e 009.
    ...(input.coupon ? { p_coupon: input.coupon } : {}),
    ...(input.paymentMethod && input.paymentMethod !== 'pix' ? { p_payment_method: input.paymentMethod } : {}),
    ...(input.paymentMethod === 'dinheiro' && input.changeFor != null ? { p_change_for: input.changeFor } : {}),
  });
  if (error) {
    if (error.code === 'PGRST202' && input.paymentMethod && input.paymentMethod !== 'pix')
      throw new Error('No momento só aceitamos Pix pelo site. Escolha Pix ou fale com a gente pelo WhatsApp.');
    throw error;
  }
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

/** Cliente: registra o comprovante já enviado ao storage e coloca o pagamento em análise. */
export async function submitPaymentProof(orderId: string, path: string, fileName: string) {
  const { error } = await supabase.rpc('submit_payment_proof', {
    p_order_id: orderId,
    p_path: path,
    p_name: fileName,
  });
  if (error) throw error;
}

// ---------- Admin ----------

export interface OrderFilters {
  status?: OrderStatus | '';
  payment?: PaymentStatus | '';
  from?: string; // YYYY-MM-DD
  to?: string;
}

export async function listOrders(filters: OrderFilters = {}) {
  let query = supabase.from('orders').select(LIST_SELECT).order('created_at', { ascending: false }).limit(500);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.payment) query = query.eq('payment_status', filters.payment);
  if (filters.from) query = query.gte('created_at', startOfDay(parseInputDate(filters.from)).toISOString());
  if (filters.to) query = query.lte('created_at', endOfDay(parseInputDate(filters.to)).toISOString());
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Order[];
}

/** Quantos comprovantes estão esperando conferência. */
export async function countProofsToReview() {
  const { count, error } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('payment_status', 'em_analise');
  if (error) throw error;
  return count ?? 0;
}

export async function updateOrderStatus(id: string, status: OrderStatus) {
  const { error } = await supabase.from('orders').update({ status }).eq('id', id);
  if (error) throw error;
}

export type PaymentReviewAction = 'aprovar' | 'recusar' | 'reabrir';

/** Admin: confirma, recusa ou desfaz a conferência do pagamento. */
export async function reviewPayment(orderId: string, action: PaymentReviewAction, note = '') {
  const { error } = await supabase.rpc('review_payment', {
    p_order_id: orderId,
    p_action: action,
    p_note: note,
  });
  if (error) throw error;
}

/** Define (ou limpa) o valor de um item "Sob orçamento". O total é recalculado no banco. */
export async function setItemSubtotal(itemId: string, subtotal: number | null) {
  const { error } = await supabase.from('order_items').update({ subtotal }).eq('id', itemId);
  if (error) throw error;
}
