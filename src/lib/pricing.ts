import type { CartCatalogPiece, CartItem, Product } from '../types';

export const round = (value: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round((value + Number.EPSILON) * f) / f;
};

/** Produto com preço por m² cadastrado (os demais são "Sob orçamento"). */
export const isPricedByArea = (p: Product) => p.pricing_type === 'm2' && p.price_per_m2 != null;

export const calcArea = (w: number | null, h: number | null) => (w && h ? round(w * h, 4) : null);

/** Preço por m² do produto (null = sob orçamento). */
export function unitPrice(p: Product): number | null {
  if (!isPricedByArea(p)) return null;
  return Number(p.price_per_m2);
}

/**
 * Prévia do subtotal no navegador. O valor oficial é recalculado no banco
 * (função create_order), com o preço vigente do produto.
 */
export function calcSubtotal(p: Product, w: number | null, h: number | null, qty: number): number | null {
  const unit = unitPrice(p);
  if (unit == null || !w || !h || qty < 1) return null;
  return round(w * h * unit * qty);
}

/**
 * Preço por unidade de uma peça do catálogo para a quantidade pedida
 * (mesma regra do banco): a maior faixa alcançada; senão o Valor da peça.
 */
export function catalogUnitPrice(piece: Pick<CartCatalogPiece, 'price' | 'tiers'>, qty: number): number {
  const tier = [...(piece.tiers ?? [])].sort((a, b) => b.min_qty - a.min_qty).find((t) => t.min_qty <= qty);
  return Number(tier ? tier.unit_price : piece.price);
}

/** Subtotal de qualquer item do carrinho (null = sob orçamento). */
export function itemSubtotal(item: CartItem): number | null {
  if (item.catalog) return round(catalogUnitPrice(item.catalog, item.quantity) * item.quantity);
  if (!item.product) return null;
  return calcSubtotal(item.product, item.width_m, item.height_m, item.quantity);
}

/** Nome e categoria do item, seja produto ou peça do catálogo. */
export const itemName = (item: CartItem) => item.catalog?.name ?? item.product?.name ?? 'Item';
export const itemCategory = (item: CartItem) => item.product?.category ?? 'impressao_3d';

export function cartSummary(items: CartItem[]) {
  let total = 0;
  let hasQuote = false;
  for (const item of items) {
    const sub = itemSubtotal(item);
    if (sub == null) hasQuote = true;
    else total += sub;
  }
  return { total: round(total), hasQuote };
}
