import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle, XCircle } from 'lucide-react';
import { OrderItemsList } from '../components/OrderItemsList';
import { OrderTotals } from '../components/OrderTotals';
import { OrderTimeline } from '../components/OrderTimeline';
import { PaymentCard } from '../components/PaymentCard';
import { StatusBadge } from '../components/StatusBadge';
import { Alert, ErrorState, LoadingState, Spinner } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { getErrorMessage } from '../lib/errors';
import { formatCurrency, formatDateTime, formatOrderCode } from '../lib/format';
import { buildOrderSummary, whatsappLink } from '../lib/whatsapp';
import { cancelMyOrder, getOrder, getOrderHistory } from '../services/ordersService';
import { paymentMethodLabel } from '../types';
import { paymentsEnabled } from '../services/paymentService';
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

  if (loading && !data) return <LoadingState label="Carregando pedido..." />;
  if (error)
    return (
      <div className="container-page py-10">
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  if (!data?.order) return <NotFound />;

  const { order, history } = data;
  const waLink = whatsappLink(buildOrderSummary(order));
  const canCancel = order.status === 'Recebido' && ['pendente', 'recusado'].includes(order.payment_status);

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
              {order.has_pending_quote
                ? 'Vamos calcular os itens sob orçamento e liberar o pagamento aqui nesta página.'
                : paymentsEnabled
                  ? 'Pague logo abaixo, com Pix ou cartão. Assim que o pagamento for aprovado, o pedido entra em produção.'
                  : 'Faça o pagamento e envie o comprovante logo abaixo para o pedido entrar em produção.'}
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
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn-secondary">
              <MessageCircle className="h-4 w-4" /> Enviar resumo via WhatsApp
            </a>
          )}
          {canCancel && (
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
          <PaymentCard order={order} onChanged={reload} />

          <section className="card">
            <h2 className="font-semibold">Itens</h2>
            <OrderItemsList items={order.order_items ?? []} />
            <OrderTotals order={order} />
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
              <p>{paymentMethodLabel(order.payment_method)}</p>
              {order.payment_method === 'dinheiro' && order.change_for != null && (
                <p className="text-ink-soft">Troco para {formatCurrency(order.change_for)}</p>
              )}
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
