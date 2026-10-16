import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle, XCircle } from 'lucide-react';
import { OrderItemsList } from '../components/OrderItemsList';
import { OrderTimeline } from '../components/OrderTimeline';
import { StatusBadge } from '../components/StatusBadge';
import { Alert, ErrorState, LoadingState, Spinner } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { getErrorMessage } from '../lib/errors';
import { formatCurrency, formatDateTime, formatOrderCode } from '../lib/format';
import { buildOrderSummary, whatsappLink } from '../lib/whatsapp';
import { cancelMyOrder, getOrder, getOrderHistory } from '../services/ordersService';
import { PAYMENT_STATUS_LABEL } from '../types';
import NotFound from './NotFound';

export default function OrderDetail() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const isNew = params.get('novo') === '1';
  const [canceling, setCanceling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useAsync(async () => {
    const [order, history] = await Promise.all([getOrder(id), getOrderHistory(id)]);
    return { order, history };
  }, [id]);

  if (loading) return <LoadingState label="Carregando pedido..." />;
  if (error)
    return (
      <div className="container-page py-10">
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  if (!data?.order) return <NotFound />;

  const { order, history } = data;
  const waLink = whatsappLink(buildOrderSummary(order));

  const handleCancel = async () => {
    if (!confirm('Deseja realmente cancelar este pedido?')) return;
    setCanceling(true);
    setActionError(null);
    try {
      await cancelMyOrder(order.id);
      reload();
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setCanceling(false);
    }
  };

  return (
    <div className="container-page py-10">
      <Link to="/meus-pedidos" className="btn-ghost -ml-3 mb-4">
        <ArrowLeft className="h-4 w-4" /> Meus pedidos
      </Link>

      {isNew && (
        <div className="mb-6">
          <Alert variant="success">
            <p className="font-semibold">Pedido {formatOrderCode(order.code)} recebido!</p>
            <p className="mt-1">
              Acompanhe o status por aqui.
              {waLink && ' Se quiser agilizar, envie o resumo pelo WhatsApp.'}
            </p>
          </Alert>
        </div>
      )}

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">Pedido {formatOrderCode(order.code)}</h1>
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-sm text-ink-soft">Feito em {formatDateTime(order.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {waLink && (
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn-primary">
              <MessageCircle className="h-4 w-4" /> Enviar resumo via WhatsApp
            </a>
          )}
          {order.status === 'Recebido' && (
            <button type="button" className="btn-danger" onClick={handleCancel} disabled={canceling}>
              {canceling ? <Spinner /> : <XCircle className="h-4 w-4" />} Cancelar pedido
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="mb-6">
          <Alert variant="error">{actionError}</Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="card">
            <h2 className="font-semibold">Itens</h2>
            <OrderItemsList items={order.order_items ?? []} />
            <div className="flex items-baseline justify-between border-t border-gray-100 pt-4">
              <span className="text-sm text-ink-soft">Total</span>
              <span className="text-xl font-semibold">{formatCurrency(order.total)}</span>
            </div>
            {order.has_pending_quote && (
              <p className="mt-2 text-sm text-brand-700">Há itens aguardando orçamento — o total será atualizado.</p>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card space-y-3 text-sm">
            <h2 className="font-semibold">Detalhes</h2>
            <div>
              <p className="text-ink-soft">Recebimento</p>
              <p>{order.delivery_method === 'entrega' ? 'Entrega' : 'Retirada no local'}</p>
              {order.delivery_address && <p className="text-ink-soft">{order.delivery_address}</p>}
            </div>
            <div>
              <p className="text-ink-soft">Pagamento</p>
              <p>{PAYMENT_STATUS_LABEL[order.payment_status]}</p>
            </div>
            {order.notes && (
              <div>
                <p className="text-ink-soft">Observações</p>
                <p className="whitespace-pre-line">{order.notes}</p>
              </div>
            )}
          </section>
          <section className="card">
            <h2 className="mb-4 font-semibold">Histórico</h2>
            <OrderTimeline history={history} />
          </section>
        </aside>
      </div>
    </div>
  );
}
