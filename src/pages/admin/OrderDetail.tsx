import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, Mail, MessageCircle, Phone, RotateCcw, Save, XCircle } from 'lucide-react';
import { OrderItemsList } from '../../components/OrderItemsList';
import { OrderTimeline } from '../../components/OrderTimeline';
import { PaymentBadge } from '../../components/PaymentBadge';
import { ProofViewButton } from '../../components/ProofViewButton';
import { StatusBadge } from '../../components/StatusBadge';
import { Alert, ErrorState, LoadingState, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { getErrorMessage } from '../../lib/errors';
import { formatCurrency, formatDateTime, formatOrderCode, parseDecimal } from '../../lib/format';
import { customerWhatsappNumber, whatsappLink } from '../../lib/whatsapp';
import {
  getOrder,
  getOrderHistory,
  reviewPayment,
  setItemSubtotal,
  updateOrderStatus,
  type PaymentReviewAction,
} from '../../services/ordersService';
import { OrderTotals } from '../../components/OrderTotals';
import { ORDER_STATUSES, PRODUCTION_STATUSES, paymentMethodLabel, paysOnDelivery, type Order, type OrderItem, type OrderStatus } from '../../types';
import NotFound from '../NotFound';

const MP_STATUS_LABEL: Record<string, string> = {
  approved: 'aprovado',
  pending: 'aguardando pagamento',
  in_process: 'em análise',
  authorized: 'autorizado',
  rejected: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
  charged_back: 'contestado',
};

function ItemPriceEditor({ item, onSaved }: { item: OrderItem; onSaved: () => void }) {
  const [value, setValue] = useState(item.subtotal != null ? Number(item.subtotal).toFixed(2).replace('.', ',') : '');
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

/** Conferência do pagamento: ver comprovante, confirmar, recusar ou desfazer. */
function PaymentReview({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<PaymentReviewAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: PaymentReviewAction, msg?: string) => {
    if (msg && !confirm(msg)) return;
    setBusy(action);
    setError(null);
    try {
      await reviewPayment(order.id, action, action === 'recusar' ? note : '');
      setRejecting(false);
      setNote('');
      onChanged();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const status = order.payment_status;
  const canApprove = status !== 'pago' && status !== 'reembolsado' && !order.has_pending_quote && order.status !== 'Cancelado';

  return (
    <section className={`card space-y-4 ${status === 'em_analise' ? 'border-blue-300 ring-1 ring-blue-200' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Pagamento</h2>
        <PaymentBadge status={status} />
      </div>

      <div className="flex items-baseline justify-between text-sm">
        <span className="text-ink-soft">Valor</span>
        <span className="text-lg font-semibold">{formatCurrency(order.total)}</span>
      </div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-ink-soft">Forma</span>
        <span className="font-medium">
          {paymentMethodLabel(order.payment_method)}
          {order.online_payment && order.payment_reference && <span className="font-normal text-ink-soft"> · pelo site</span>}
        </span>
      </div>
      {order.online_payment && order.payment_reference && (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-ink-soft">Mercado Pago</span>
          <span className="text-right font-medium">
            nº {order.payment_reference}
            {order.mp_status && <span className="font-normal text-ink-soft"> · {MP_STATUS_LABEL[order.mp_status] ?? order.mp_status}</span>}
          </span>
        </div>
      )}
      {order.payment_method === 'dinheiro' && order.change_for != null && (
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-ink-soft">Troco para</span>
          <span className="font-medium">
            {formatCurrency(order.change_for)}
            {!order.has_pending_quote && ` (levar ${formatCurrency(Number(order.change_for) - Number(order.total))})`}
          </span>
        </div>
      )}
      {paysOnDelivery(order.payment_method, order.online_payment) && status === 'pendente' && (
        <p className="text-sm text-ink-soft">
          O cliente paga {order.delivery_method === 'entrega' ? 'na entrega' : 'na retirada'}. O pedido pode entrar em produção antes;
          marque como pago quando receber.
        </p>
      )}

      {order.has_pending_quote && (
        <Alert variant="warning">Defina o valor dos itens sob orçamento para liberar o pagamento do cliente.</Alert>
      )}

      {order.payment_proof_path ? (
        <div className="space-y-2">
          <ProofViewButton path={order.payment_proof_path} fileName={order.payment_proof_name} className="btn-secondary w-full" />
          {order.payment_proof_uploaded_at && (
            <p className="text-xs text-ink-soft">Enviado em {formatDateTime(order.payment_proof_uploaded_at)}</p>
          )}
        </div>
      ) : (
        status !== 'pago' && <p className="text-sm text-ink-soft">O cliente ainda não enviou o comprovante.</p>
      )}

      {status === 'pago' && order.payment_reviewed_at && (
        <p className="text-sm text-green-700">Confirmado em {formatDateTime(order.payment_reviewed_at)}.</p>
      )}
      {status === 'recusado' && order.payment_note && (
        <p className="text-sm text-red-700">Recusado: {order.payment_note}</p>
      )}

      {error && <Alert variant="error">{error}</Alert>}

      {rejecting ? (
        <div className="space-y-2">
          <label className="label" htmlFor="reject-note">Motivo da recusa (o cliente vai ver)</label>
          <textarea
            id="reject-note"
            className="input min-h-[70px]"
            placeholder="Ex.: valor diferente do total, comprovante ilegível..."
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <button type="button" className="btn-danger flex-1" disabled={busy !== null || !note.trim()} onClick={() => run('recusar')}>
              {busy === 'recusar' ? <Spinner /> : <XCircle className="h-4 w-4" />} Recusar
            </button>
            <button type="button" className="btn-ghost" onClick={() => setRejecting(false)}>
              Voltar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {canApprove && (
            <button
              type="button"
              className="btn w-full bg-green-600 text-white hover:bg-green-700"
              disabled={busy !== null}
              onClick={() =>
                run(
                  'aprovar',
                  order.payment_proof_path
                    ? undefined
                    : paysOnDelivery(order.payment_method, order.online_payment)
                      ? `Confirmar que recebeu ${formatCurrency(order.total)} (${paymentMethodLabel(order.payment_method).toLowerCase()})?`
                      : 'O cliente não enviou comprovante. Confirmar que o pagamento foi recebido por outro meio?',
                )
              }
            >
              {busy === 'aprovar' ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />}
              {order.payment_proof_path ? 'Confirmar pagamento' : 'Marcar como pago'}
            </button>
          )}
          {status === 'em_analise' && (
            <button type="button" className="btn-danger w-full" disabled={busy !== null} onClick={() => setRejecting(true)}>
              <XCircle className="h-4 w-4" /> Recusar comprovante
            </button>
          )}
          {status === 'pago' && (
            <button
              type="button"
              className="btn-ghost w-full"
              disabled={busy !== null}
              onClick={() => run('reabrir', 'Desfazer a confirmação deste pagamento?')}
            >
              {busy === 'reabrir' ? <Spinner /> : <RotateCcw className="h-4 w-4" />} Desfazer confirmação
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default function AdminOrderDetail() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useAsync(async () => {
    const [order, history] = await Promise.all([getOrder(id), getOrderHistory(id)]);
    return { order, history };
  }, [id]);

  const [status, setStatus] = useState<OrderStatus>('Recebido');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (data?.order) setStatus(data.order.status);
  }, [data?.order]);

  if (loading && !data) return <LoadingState label="Carregando pedido..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.order) return <NotFound />;

  const { order, history } = data;
  const paid = order.payment_status === 'pago';
  // Pix: só produz depois de confirmar. Cartão/dinheiro: paga na retirada/entrega.
  const needsPayment = !paid && !paysOnDelivery(order.payment_method, order.online_payment);
  const customerWa = whatsappLink(
    `Olá${order.profiles?.full_name ? `, ${order.profiles.full_name.split(' ')[0]}` : ''}! Sobre o seu pedido ${formatOrderCode(order.code)}: `,
    customerWhatsappNumber(order.profiles?.phone),
  );

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await updateOrderStatus(order.id, status);
      setFeedback({ type: 'success', text: 'Status atualizado.' });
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
        <PaymentBadge status={order.payment_status} short />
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
            <OrderTotals order={order} />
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
          <PaymentReview order={order} onChanged={reload} />

          <section className="card space-y-4">
            <h2 className="font-semibold">Status do pedido</h2>
            <div>
              <label className="label" htmlFor="status">Status</label>
              <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
                {ORDER_STATUSES.map((s) => {
                  const locked = needsPayment && PRODUCTION_STATUSES.includes(s) && s !== order.status;
                  return (
                    <option key={s} value={s} disabled={locked}>
                      {s}{locked ? ' — confirme o pagamento' : ''}
                    </option>
                  );
                })}
              </select>
              {needsPayment && (
                <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-soft">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  "Em produção" e as etapas seguintes ficam liberadas depois que o pagamento for confirmado.
                </p>
              )}
            </div>
            {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}
            <button type="button" className="btn-primary w-full" onClick={handleSave} disabled={status === order.status || saving}>
              {saving && <Spinner />} Salvar status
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
