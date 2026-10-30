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
export function calcSubtotal(
  p: Product,
  w: number | null,
  h: number | null,
  qty: number,
  discount = 0,
): number | null {
  const unit = unitPrice(p, discount);
  if (unit == null || !w || !h || qty < 1) return null;
  return round(w * h * unit * qty);
}

/** Preço por m² com o desconto de lojista (mesma conta feita no banco). */
export function unitPrice(p: Product, discount = 0): number | null {
  if (!isPricedByArea(p)) return null;
  return round(Number(p.price_per_m2) * (1 - discount / 100));
}

export function cartSummary(items: CartItem[], discount = 0) {
  let total = 0;
  let hasQuote = false;
  for (const item of items) {
    const sub = calcSubtotal(item.product, item.width_m, item.height_m, item.quantity, discount);
    if (sub == null) hasQuote = true;
    else total += sub;
  }
  return { total: round(total), hasQuote };
}
