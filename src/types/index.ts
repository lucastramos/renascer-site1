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

export type PaymentMethod = 'pix' | 'cartao_credito' | 'cartao_debito' | 'dinheiro';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  dinheiro: 'Dinheiro',
};

/** Rótulo da forma de pagamento (pedidos antigos sem forma = Pix). */
export const paymentMethodLabel = (m: string | null | undefined) =>
  PAYMENT_METHOD_LABEL[(m ?? 'pix') as PaymentMethod] ?? m ?? 'Pix';

/** Cartão/dinheiro pago na retirada ou na entrega (só pedidos antigos; hoje tudo é pago pelo site). */
export const paysOnDelivery = (m: string | null | undefined, online?: boolean | null) => !online && !!m && m !== 'pix';

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pendente: 'Aguardando pagamento',
  em_analise: 'Comprovante em análise',
  pago: 'Pagamento confirmado',
  recusado: 'Comprovante recusado',
  reembolsado: 'Reembolsado',
};

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: Role;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  description: string | null;
  pricing_type: PricingType;
  price_per_m2: number | null;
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
  /** Pago (ou a pagar) pelo site, no Mercado Pago (supabase/016_mercado_pago.sql). */
  online_payment?: boolean;
  /** Nº do pagamento no Mercado Pago. */
  payment_reference?: string | null;
  mp_status?: string | null;
  mp_status_detail?: string | null;
  /** Pix gerado e ainda não pago. */
  pix_qr_code?: string | null;
  pix_qr_base64?: string | null;
  pix_expires_at?: string | null;
  payment_proof_path: string | null;
  payment_proof_name: string | null;
  payment_proof_uploaded_at: string | null;
  payment_reviewed_at: string | null;
  payment_note: string | null;
  /** Cupom usado no pedido. */
  coupon_code?: string | null;
  coupon_percent?: number;
  /** Valor descontado pelo cupom (R$). */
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

/** Peça do Catálogo 3D no carrinho (preço fixo por unidade). */
export interface CartCatalogPiece {
  id: string;
  name: string;
  /** Foto de capa (caminho no bucket "catalogo"). */
  image: string | null;
  /** "Valor" da peça no momento em que foi ao carrinho (prévia; o banco confirma). */
  price: number;
  /** Preço por quantidade: a partir de `min_qty` unidades, `unit_price` cada. */
  tiers?: { min_qty: number; unit_price: number }[];
}

export interface CartItem {
  localId: string;
  /** Produto (banner, adesivo, 3D sob orçamento). Ausente quando é peça do catálogo. */
  product?: Product;
  /** Peça do Catálogo 3D. */
  catalog?: CartCatalogPiece;
  width_m: number | null;
  height_m: number | null;
  quantity: number;
  notes: string;
  file_path: string | null;
  file_name: string | null;
}
