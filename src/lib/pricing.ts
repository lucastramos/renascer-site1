import type { CartItem, Product } from '../types';

export const round = (value: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round((value + Number.EPSILON) * f) / f;
};

/** Produto com preço por m² cadastrado (os demais são "Sob orçamento"). */
export const isPricedByArea = (p: Product) => p.pricing_type === 'm2' && p.price_per_m2 != null;

export const calcArea = (w: number | null, h: number | null) => (w && h ? round(w * h, 4) : null);

/**
 * Prévia do subtotal no navegador. O valor oficial é recalculado no banco
 * (função create_order), com o preço vigente do produto.
 */
/** Quem está comprando: cliente comum ou revendedor aprovado (com % opcional). */
export interface PriceTier {
  reseller: boolean;
  discount: number;
}

export const COMMON_TIER: PriceTier = { reseller: false, discount: 0 };

/**
 * Preço por m² que o cliente paga (mesma regra do banco):
 * revendedor → preço revendedor do produto, se houver; senão preço comum − % do revendedor.
 */
export function unitPrice(p: Product, tier: PriceTier = COMMON_TIER): number | null {
  if (!isPricedByArea(p)) return null;
  if (tier.reseller && p.reseller_price_per_m2 != null) return Number(p.reseller_price_per_m2);
  return round(Number(p.price_per_m2) * (1 - (tier.reseller ? tier.discount : 0) / 100));
}

export function calcSubtotal(
  p: Product,
  w: number | null,
  h: number | null,
  qty: number,
  tier: PriceTier = COMMON_TIER,
): number | null {
  const unit = unitPrice(p, tier);
  if (unit == null || !w || !h || qty < 1) return null;
  return round(w * h * unit * qty);
}

export function cartSummary(items: CartItem[], tier: PriceTier = COMMON_TIER) {
  let total = 0;
  let hasQuote = false;
  for (const item of items) {
    const sub = calcSubtotal(item.product, item.width_m, item.height_m, item.quantity, tier);
    if (sub == null) hasQuote = true;
    else total += sub;
  }
  return { total: round(total), hasQuote };
}
