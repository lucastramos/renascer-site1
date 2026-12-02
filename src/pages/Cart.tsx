import { Link } from 'react-router-dom';
import { FileText, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { Alert, EmptyState, PageHeader } from '../components/ui';
import { useCart } from '../contexts/CartContext';
import { CATEGORY_LABEL } from '../lib/categories';
import { formatArea, formatCurrency, formatNumber } from '../lib/format';
import { calcArea, catalogUnitPrice, itemCategory, itemName, itemSubtotal } from '../lib/pricing';
import { catalogPhotoUrl } from '../services/catalogService';

export default function Cart() {
  const { items, total, hasQuote, removeItem, setQuantity } = useCart();

  if (items.length === 0) {
    return (
      <div className="container-page py-10">
        <PageHeader title="Carrinho" />
        <EmptyState
          icon={<ShoppingCart className="h-6 w-6" />}
          title="Seu carrinho está vazio"
          description="Escolha um produto, informe as medidas e adicione ao carrinho."
          action={
            <Link to="/produtos/banners" className="btn-primary">
              Ver produtos
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="container-page py-10">
      <PageHeader title="Carrinho" subtitle={`${items.length} ${items.length === 1 ? 'item' : 'itens'}`} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <ul className="card divide-y divide-line p-0">
          {items.map((item) => {
            const sub = itemSubtotal(item);
            const area = calcArea(item.width_m, item.height_m);
            return (
              <li key={item.localId} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 gap-3">
                {item.catalog?.image && (
                  <img
                    src={catalogPhotoUrl(item.catalog.image)}
                    alt=""
                    className="h-16 w-16 shrink-0 rounded-lg border border-line object-cover"
                  />
                )}
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">
                    {formatNumber(item.quantity)}× {itemName(item)}
                    <span className="ml-2 text-xs font-normal text-ink-soft">{item.catalog ? 'Catálogo 3D' : CATEGORY_LABEL[itemCategory(item)]}</span>
                  </p>
                  {item.width_m != null && item.height_m != null && (
                    <p className="text-sm text-ink-soft">
                      {formatNumber(item.width_m)} m × {formatNumber(item.height_m)} m
                      {area != null && ` · ${formatArea(area)}`}
                    </p>
                  )}
                  {item.file_name && (
                    <p className="flex items-center gap-1.5 text-sm text-ink-soft">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.file_name}</span>
                    </p>
                  )}
                  {item.notes && <p className="text-sm text-ink-soft">Obs.: {item.notes}</p>}
                  {item.catalog && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <div className="inline-flex items-center rounded-xl border border-line">
                        <button
                          type="button"
                          className="px-2.5 py-1.5 text-ink-soft hover:text-ink disabled:opacity-40"
                          onClick={() => setQuantity(item.localId, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          aria-label="Diminuir quantidade"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="min-w-[2.5rem] text-center text-sm font-medium">{formatNumber(item.quantity)}</span>
                        <button
                          type="button"
                          className="px-2.5 py-1.5 text-ink-soft hover:text-ink"
                          onClick={() => setQuantity(item.localId, item.quantity + 1)}
                          aria-label="Aumentar quantidade"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <span className="text-sm text-ink-soft">
                        {formatCurrency(catalogUnitPrice(item.catalog, item.quantity))} /un.
                      </span>
                    </div>
                  )}
                </div>
                </div>
                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  {sub != null ? (
                    <span className="font-semibold">{formatCurrency(sub)}</span>
                  ) : (
                    <span className="text-sm font-medium text-brand-700">Sob orçamento</span>
                  )}
                  <button type="button" className="btn-ghost px-2 py-1.5 text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => removeItem(item.localId)}>
                    <Trash2 className="h-4 w-4" /> Remover
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="card h-fit space-y-4 lg:sticky lg:top-24">
          <h2 className="font-semibold">Resumo</h2>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-ink-soft">Total estimado</span>
            <span className="text-2xl font-semibold">{formatCurrency(total)}</span>
          </div>
          {hasQuote && (
            <Alert variant="warning">Itens sob orçamento serão precificados pela nossa equipe após a análise.</Alert>
          )}
          <p className="text-xs text-ink-soft">O valor final é confirmado pelo sistema ao enviar o pedido.</p>
          <Link to="/checkout" className="btn-primary w-full py-3">
            Finalizar pedido
          </Link>
          <Link to="/" className="btn-ghost w-full">
            Continuar comprando
          </Link>
        </aside>
      </div>
    </div>
  );
}
