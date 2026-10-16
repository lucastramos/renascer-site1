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
export function calcSubtotal(p: Product, w: number | null, h: number | null, qty: number): number | null {
  if (!isPricedByArea(p) || !w || !h || qty < 1) return null;
  return round(w * h * Number(p.price_per_m2) * qty);
}

export function cartSummary(items: CartItem[]) {
  let total = 0;
  let hasQuote = false;
  for (const item of items) {
    const sub = calcSubtotal(item.product, item.width_m, item.height_m, item.quantity);
    if (sub == null) hasQuote = true;
    else total += sub;
  }
  return { total: round(total), hasQuote };
}
