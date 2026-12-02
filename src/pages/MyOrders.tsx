import { Link } from 'react-router-dom';
import { ChevronRight, ClipboardList, MapPin } from 'lucide-react';
import { PaymentBadge } from '../components/PaymentBadge';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useAsync } from '../hooks/useAsync';
import { formatCurrency, formatDate, formatOrderCode } from '../lib/format';
import { listMyOrders } from '../services/ordersService';

export default function MyOrders() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error, reload } = useAsync(() => listMyOrders(userId), [userId]);

  return (
    <div className="container-page py-10">
      <PageHeader
        title="Meus pedidos"
        subtitle="Acompanhe o andamento e o pagamento de cada pedido."
        action={
          <Link to="/enderecos" className="btn-secondary">
            <MapPin className="h-4 w-4" /> Meus endereços
          </Link>
        }
      />
      {loading ? (
        <LoadingState label="Carregando pedidos..." />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="Você ainda não fez pedidos"
          description="Quando fizer um pedido, ele aparecerá aqui com o status atualizado."
          action={
            <Link to="/produtos/banners" className="btn-primary">
              Fazer um pedido
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {data.map((o) => {
            const itemsCount = o.order_items?.length ?? 0;
            const needsPayment =
              o.status !== 'Cancelado' && !o.has_pending_quote && ['pendente', 'recusado'].includes(o.payment_status);
            return (
              <li key={o.id}>
                <Link
                  to={`/meus-pedidos/${o.id}`}
                  className="card flex items-center gap-4 transition hover:border-brand-300 hover:shadow-md"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">Pedido {formatOrderCode(o.code)}</span>
                      <StatusBadge status={o.status} />
                      {o.status !== 'Cancelado' && <PaymentBadge status={o.payment_status} method={o.payment_method} online={o.online_payment} short />}
                    </div>
                    <p className="mt-1 truncate text-sm text-ink-soft">
                      {formatDate(o.created_at)} · {itemsCount} {itemsCount === 1 ? 'item' : 'itens'} ·{' '}
                      {o.order_items?.map((i) => i.product_name).join(', ')}
                    </p>
                    {needsPayment && (
                      <p className="mt-1 text-sm font-medium text-brand-700">Envie o comprovante de pagamento →</p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatCurrency(o.total)}</p>
                    {o.has_pending_quote && <p className="text-xs text-brand-700">+ orçamento</p>}
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-ink-faint" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
