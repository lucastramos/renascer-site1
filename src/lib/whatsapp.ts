import type { Order } from '../types';
import { config } from './config';
import { CATEGORY_LABEL } from './categories';
import { formatArea, formatCurrency, formatNumber, formatOrderCode } from './format';

export function whatsappLink(text: string, phone = config.whatsappNumber): string | null {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Converte telefone brasileiro (DDD + número) para o formato do WhatsApp. */
export function customerWhatsappNumber(phone: string | null | undefined) {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length <= 11 ? `55${digits}` : digits;
}

export function buildOrderSummary(order: Order): string {
  const lines: string[] = [];
  lines.push(`Olá! Acabei de fazer o pedido ${formatOrderCode(order.code)} pelo site.`);
  if (order.profiles?.full_name) lines.push(`Cliente: ${order.profiles.full_name}`);
  lines.push('');
  lines.push('*Itens:*');
  for (const item of order.order_items ?? []) {
    const parts = [`• ${formatNumber(item.quantity)}x ${item.product_name} (${CATEGORY_LABEL[item.category]})`];
    if (item.width_m && item.height_m) {
      parts.push(
        `${formatNumber(item.width_m)} m × ${formatNumber(item.height_m)} m` +
          (item.area_m2 ? ` = ${formatArea(item.area_m2)}` : ''),
      );
    }
    parts.push(item.subtotal != null ? formatCurrency(item.subtotal) : 'Sob orçamento');
    lines.push(parts.join(' — '));
    if (item.notes) lines.push(`   Obs.: ${item.notes}`);
  }
  lines.push('');
  lines.push(
    `*Total:* ${formatCurrency(order.total)}${order.has_pending_quote ? ' + itens sob orçamento' : ''}`,
  );
  lines.push(
    `*Entrega:* ${order.delivery_method === 'entrega' ? `Entrega — ${order.delivery_address ?? ''}` : 'Retirada no local'}`,
  );
  if (order.notes) lines.push(`*Observações:* ${order.notes}`);
  return lines.join('\n');
}
