import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, MessageCircle, Phone, Save } from 'lucide-react';
import { OrderItemsList } from '../../components/OrderItemsList';
import { OrderTimeline } from '../../components/OrderTimeline';
import { StatusBadge } from '../../components/StatusBadge';
import { Alert, ErrorState, LoadingState, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { getErrorMessage } from '../../lib/errors';
import { formatCurrency, formatDateTime, formatOrderCode, parseDecimal } from '../../lib/format';
import { customerWhatsappNumber, whatsappLink } from '../../lib/whatsapp';
import { getOrder, getOrderHistory, setItemSubtotal, updateOrder } from '../../services/ordersService';
import { ORDER_STATUSES, PAYMENT_STATUS_LABEL, type OrderItem, type OrderStatus, type PaymentStatus } from '../../types';
import NotFound from '../NotFound';

function ItemPriceEditor({ item, onSaved }: { item: OrderItem; onSaved: () => void }) {
  const [value, setValue] = useState(item.subtotal != null ? String(item.subtotal).replace('.', ',') : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const parsed = value.trim() === '' ? null : parseDecimal(value);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) return setError('Valor inválido');
    setSaving(true);
    try {
      await setItemSubtotal(item.id, parsed === null ? null : Math.round(parsed * 100) / 100);
      onSaved();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full sm:w-52">
      <label className="mb-1 block text-xs font-medium text-brand-700" htmlFor={`price-${item.id}`}>
        {item.subtotal == null ? 'Definir valor do orçamento' : 'Valor do orçamento'}
      </label>
      <div className="flex gap-2">
        <input
          id={`price-${item.id}`}
          className="input py-2"
          inputMode="decimal"
          placeholder="R$ 0,00"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button type="button" className="btn-primary px-3 py-2" onClick={save} disabled={saving} aria-label="Salvar valor">
          {saving ? <Spinner /> : <Save className="h-4 w-4" />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export default function AdminOrderDetail() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useAsync(async () => {
    const [order, history] = await Promise.all([getOrder(id), getOrderHistory(id)]);
    return { order, history };
  }, [id]);

  const [status, setStatus] = useState<OrderStatus>('Recebido');
  const [payment, setPayment] = useState<PaymentStatus>('pendente');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (data?.order) {
      setStatus(data.order.status);
      setPayment(data.order.payment_status);
    }
  }, [data?.order]);

  if (loading && !data) return <LoadingState label="Carregando pedido..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.order) return <NotFound />;

  const { order, history } = data;
  const changed = status !== order.status || payment !== order.payment_status;
  const customerWa = whatsappLink(
    `Olá${order.profiles?.full_name ? `, ${order.profiles.full_name.split(' ')[0]}` : ''}! Sobre o seu pedido ${formatOrderCode(order.code)}: `,
    customerWhatsappNumber(order.profiles?.phone),
  );

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await updateOrder(order.id, { status, payment_status: payment });
      setFeedback({ type: 'success', text: 'Pedido atualizado.' });
      reload();
    } catch (e) {
      setFeedback({ type: 'error', text: getErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <Link to="/admin/pedidos" className="btn-ghost -ml-3 mb-4">
        <ArrowLeft className="h-4 w-4" /> Pedidos
      </Link>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Pedido {formatOrderCode(order.code)}</h1>
        <StatusBadge status={order.status} />
        <span className="text-sm text-ink-soft">{formatDateTime(order.created_at)}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card">
            <h2 className="font-semibold">Itens</h2>
            <OrderItemsList
              items={order.order_items ?? []}
              renderPrice={(item) =>
                item.unit_price == null ? (
                  <ItemPriceEditor key={`${item.id}-${item.subtotal}`} item={item} onSaved={reload} />
                ) : (
                  <span className="font-semibold">{formatCurrency(item.subtotal)}</span>
                )
              }
            />
            <div className="flex items-baseline justify-between border-t border-gray-100 pt-4">
              <span className="text-sm text-ink-soft">Total</span>
              <span className="text-xl font-semibold">{formatCurrency(order.total)}</span>
            </div>
            {order.has_pending_quote && (
              <p className="mt-2 text-sm text-brand-700">Defina o valor dos itens sob orçamento para fechar o total.</p>
            )}
          </section>

          {(order.notes || order.delivery_method === 'entrega') && (
            <section className="card space-y-3 text-sm">
              <h2 className="font-semibold">Recebimento e observações</h2>
              <p>
                <span className="text-ink-soft">Forma: </span>
                {order.delivery_method === 'entrega' ? 'Entrega' : 'Retirada no local'}
              </p>
              {order.delivery_address && (
                <p><span className="text-ink-soft">Endereço: </span>{order.delivery_address}</p>
              )}
              {order.notes && <p className="whitespace-pre-line"><span className="text-ink-soft">Obs.: </span>{order.notes}</p>}
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card space-y-4">
            <h2 className="font-semibold">Atualizar pedido</h2>
            <div>
              <label className="label" htmlFor="status">Status</label>
              <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="payment">Pagamento</label>
              <select id="payment" className="input" value={payment} onChange={(e) => setPayment(e.target.value as PaymentStatus)}>
                {(Object.keys(PAYMENT_STATUS_LABEL) as PaymentStatus[]).map((p) => (
                  <option key={p} value={p}>{PAYMENT_STATUS_LABEL[p]}</option>
                ))}
              </select>
            </div>
            {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}
            <button type="button" className="btn-primary w-full" onClick={handleSave} disabled={!changed || saving}>
              {saving && <Spinner />} Salvar alterações
            </button>
          </section>

          <section className="card space-y-2 text-sm">
            <h2 className="mb-2 font-semibold">Cliente</h2>
            <p className="font-medium">{order.profiles?.full_name ?? '—'}</p>
            {order.profiles?.email && (
              <a href={`mailto:${order.profiles.email}`} className="flex items-center gap-2 text-ink-soft hover:text-ink">
                <Mail className="h-4 w-4" /> {order.profiles.email}
              </a>
            )}
            {order.profiles?.phone && (
              <p className="flex items-center gap-2 text-ink-soft"><Phone className="h-4 w-4" /> {order.profiles.phone}</p>
            )}
            {customerWa && (
              <a href={customerWa} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-2 w-full">
                <MessageCircle className="h-4 w-4" /> Conversar no WhatsApp
              </a>
            )}
          </section>

          <section className="card">
            <h2 className="mb-4 font-semibold">Histórico de status</h2>
            <OrderTimeline history={history} />
          </section>
        </aside>
      </div>
    </div>
  );
}
