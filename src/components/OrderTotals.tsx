import { TicketPercent } from 'lucide-react';
import { formatCurrency } from '../lib/format';
import type { Order } from '../types';

/** Subtotal, desconto do cupom (se houver) e total do pedido. */
export function OrderTotals({ order }: { order: Order }) {
  const discount = Number(order.discount_amount ?? 0);
  const hasCoupon = !!order.coupon_code;
  return (
    <div className="space-y-1.5 border-t border-line pt-4">
      {hasCoupon && (
        <>
          <div className="flex justify-between text-sm text-ink-soft">
            <span>Subtotal</span>
            <span>{formatCurrency(Number(order.total) + discount)}</span>
          </div>
          <div className="flex justify-between text-sm font-medium text-green-700">
            <span className="inline-flex items-center gap-1.5">
              <TicketPercent className="h-4 w-4" /> Cupom {order.coupon_code} (−{Number(order.coupon_percent ?? 0)}%)
            </span>
            <span>−{formatCurrency(discount)}</span>
          </div>
        </>
      )}
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-ink-soft">Total</span>
        <span className="text-xl font-semibold">{formatCurrency(order.total)}</span>
      </div>
    </div>
  );
}
