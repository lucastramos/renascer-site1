export type Role = 'cliente' | 'admin';
export type Category = 'banner' | 'adesivo' | 'impressao_3d';
export type PricingType = 'm2' | 'orcamento';
export type DeliveryMethod = 'entrega' | 'retirada';
export type PaymentStatus = 'pendente' | 'em_analise' | 'pago' | 'recusado' | 'reembolsado';

export const ORDER_STATUSES = [
  'Recebido',
  'Em análise',
  'Aguardando pagamento',
  'Em produção',
  'Pronto',
  'Enviado',
  'Concluído',
  'Cancelado',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Status que só podem ser usados depois do pagamento confirmado. */
export const PRODUCTION_STATUSES: OrderStatus[] = ['Em produção', 'Pronto', 'Enviado', 'Concluído'];

export const PAYMENT_STATUSES: PaymentStatus[] = ['pendente', 'em_analise', 'pago', 'recusado', 'reembolsado'];

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pendente: 'Aguardando pagamento',
  em_analise: 'Comprovante em análise',
  pago: 'Pagamento confirmado',
  recusado: 'Comprovante recusado',
  reembolsado: 'Reembolsado',
};

/** Forma de pagamento escolhida no checkout (supabase/009_forma_pagamento.sql). */
export type PaymentMethod = 'pix' | 'cartao_credito' | 'cartao_debito' | 'dinheiro';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  dinheiro: 'Dinheiro',
};

/** Pago na retirada ou na entrega (não pelo site). */
export const isInPersonPayment = (m?: string | null) => !!m && m !== 'pix';

export type ResellerStatus = 'nenhum' | 'pendente' | 'aprovado' | 'recusado';

export const RESELLER_STATUS_LABEL: Record<ResellerStatus, string> = {
  nenhum: '—',
  pendente: 'Revendedor: aguardando',
  aprovado: 'Revendedor',
  recusado: 'Revendedor recusado',
};

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: Role;
  created_at: string;
  // Área do revendedor (colunas criadas por supabase/003_lojistas.sql)
  reseller_status?: ResellerStatus;
  reseller_discount?: number;
  company_name?: string | null;
  company_document?: string | null;
  reseller_requested_at?: string | null;
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  description: string | null;
  pricing_type: PricingType;
  price_per_m2: number | null;
  /** Preço por m² para revendedores aprovados (vazio = usa o % de desconto do revendedor). */
  reseller_price_per_m2?: number | null;
  active: boolean;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  category: Category;
  width_m: number | null;
  height_m: number | null;
  area_m2: number | null;
  quantity: number;
  unit_price: number | null;
  subtotal: number | null;
  notes: string | null;
  file_path: string | null;
  file_name: string | null;
}

export interface Order {
  id: string;
  code: number;
  customer_id: string;
  status: OrderStatus;
  delivery_method: DeliveryMethod;
  delivery_address: string | null;
  notes: string | null;
  total: number;
  has_pending_quote: boolean;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod | null;
  /** Troco para (só dinheiro). */
  change_for?: number | null;
  payment_proof_path: string | null;
  payment_proof_name: string | null;
  payment_proof_uploaded_at: string | null;
  payment_reviewed_at: string | null;
  payment_note: string | null;
  /** Desconto de revendedor aplicado no pedido (%). */
  discount_percent?: number;
  /** Pedido feito por revendedor aprovado. */
  reseller_order?: boolean;
  // Cupom (supabase/008_cupons.sql)
  coupon_code?: string | null;
  coupon_percent?: number;
  discount_amount?: number;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
  profiles?: Pick<Profile, 'full_name' | 'email' | 'phone'> | null;
}

export interface StatusHistoryEntry {
  id: number;
  order_id: string;
  status: OrderStatus;
  changed_by: string | null;
  changed_at: string;
}

export interface CartItem {
  localId: string;
  product: Product;
  width_m: number | null;
  height_m: number | null;
  quantity: number;
  notes: string;
  file_path: string | null;
  file_name: string | null;
}
