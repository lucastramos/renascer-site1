import type { ReactNode } from 'react';
import { CATEGORY_LABEL } from '../lib/categories';
import { formatArea, formatCurrency, formatNumber } from '../lib/format';
import type { OrderItem } from '../types';
import { ArtDownloadButton } from './ArtDownloadButton';

/** Lista de itens do pedido. `renderPrice` permite ao admin editar o valor. */
export function OrderItemsList({
  items,
  renderPrice,
}: {
  items: OrderItem[];
  renderPrice?: (item: OrderItem) => ReactNode;
}) {
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="font-medium">
              {formatNumber(item.quantity)}× {item.product_name}
              <span className="ml-2 text-xs font-normal text-ink-soft">{CATEGORY_LABEL[item.category]}</span>
            </p>
            {item.width_m != null && item.height_m != null && (
              <p className="text-sm text-ink-soft">
                {formatNumber(item.width_m)} m × {formatNumber(item.height_m)} m
                {item.area_m2 != null && ` · ${formatArea(item.area_m2)}`}
                {item.unit_price != null && ` · ${formatCurrency(item.unit_price)}/m²`}
              </p>
            )}
            {item.width_m == null && item.unit_price != null && (
              <p className="text-sm text-ink-soft">Peça do catálogo · {formatCurrency(item.unit_price)} /un.</p>
            )}
            {item.notes && <p className="text-sm text-ink-soft">Obs.: {item.notes}</p>}
            {item.file_path && <ArtDownloadButton path={item.file_path} fileName={item.file_name} />}
          </div>
          <div className="shrink-0 sm:text-right">
            {renderPrice ? (
              renderPrice(item)
            ) : item.subtotal != null ? (
              <span className="font-semibold">{formatCurrency(item.subtotal)}</span>
            ) : (
              <span className="text-sm font-medium text-brand-700">Sob orçamento</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
