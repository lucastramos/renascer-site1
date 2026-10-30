import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, ShoppingCart, Store } from 'lucide-react';
import { Alert, EmptyState, PageHeader, Spinner } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { getErrorMessage } from '../lib/errors';
import { formatCurrency, formatNumber } from '../lib/format';
import { calcSubtotal } from '../lib/pricing';
import { createOrder } from '../services/ordersService';
import type { DeliveryMethod } from '../types';

const OPTIONS: { value: DeliveryMethod; label: string; description: string; icon: typeof Store }[] = [
  { value: 'retirada', label: 'Retirada', description: 'Retire no local quando estiver pronto.', icon: Store },
  { value: 'entrega', label: 'Entrega', description: 'Receba no endereço informado.', icon: MapPin },
];

export default function Checkout() {
  const { items, total, hasQuote, clear } = useCart();
  const { resellerDiscount } = useAuth();
  const navigate = useNavigate();
  const [method, setMethod] = useState<DeliveryMethod>('retirada');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (items.length === 0) {
    return (
      <div className="container-page py-10">
        <PageHeader title="Finalizar pedido" />
        <EmptyState
          icon={<ShoppingCart className="h-6 w-6" />}
          title="Nada para finalizar"
          description="Seu carrinho está vazio."
          action={
            <Link to="/" className="btn-primary">
              Ver produtos
            </Link>
          }
        />
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (method === 'entrega' && address.trim().length < 10) {
      setError('Informe o endereço completo para entrega (rua, número, bairro e cidade).');
      return;
    }
    setSubmitting(true);
    try {
      const orderId = await createOrder({ deliveryMethod: method, deliveryAddress: address, notes, items });
      clear();
      navigate(`/meus-pedidos/${orderId}?novo=1`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <div className="container-page py-10">
      <PageHeader title="Finalizar pedido" />
      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1fr_340px]" noValidate>
        <div className="space-y-6">
          <fieldset className="card space-y-4">
            <legend className="sr-only">Forma de recebimento</legend>
            <h2 className="font-semibold">Como você quer receber?</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {OPTIONS.map((o) => (
                <label
                  key={o.value}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${
                    method === o.value ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400' : 'border-line hover:border-line-strong'
                  }`}
                >
                  <input
                    type="radio"
                    name="delivery"
                    value={o.value}
                    checked={method === o.value}
                    onChange={() => setMethod(o.value)}
                    className="sr-only"
                  />
                  <o.icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                  <span>
                    <span className="block font-medium">{o.label}</span>
                    <span className="block text-sm text-ink-soft">{o.description}</span>
                  </span>
                </label>
              ))}
            </div>
            {method === 'entrega' && (
              <div>
                <label className="label" htmlFor="address">
                  Endereço de entrega
                </label>
                <textarea
                  id="address"
                  className="input min-h-[80px]"
                  placeholder="Rua, número, complemento, bairro, cidade e CEP"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  maxLength={500}
                />
                <p className="mt-1.5 text-xs text-ink-soft">O valor do frete, se houver, é combinado com a equipe.</p>
              </div>
            )}
          </fieldset>

          <div className="card">
            <label className="label" htmlFor="notes">
              Observações do pedido (opcional)
            </label>
            <textarea
              id="notes"
              className="input min-h-[80px]"
              placeholder="Prazo desejado, horário para retirada..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
            />
          </div>
        </div>

        <aside className="card h-fit space-y-4 lg:sticky lg:top-24">
          <h2 className="font-semibold">Resumo do pedido</h2>
          <ul className="space-y-2 text-sm">
            {items.map((i) => {
              const sub = calcSubtotal(i.product, i.width_m, i.height_m, i.quantity, resellerDiscount);
              return (
                <li key={i.localId} className="flex justify-between gap-3">
                  <span className="text-ink-soft">
                    {formatNumber(i.quantity)}× {i.product.name}
                  </span>
                  <span className="shrink-0">{sub != null ? formatCurrency(sub) : 'Orçamento'}</span>
                </li>
              );
            })}
          </ul>
          <div className="flex items-baseline justify-between border-t border-line pt-4">
            <span className="text-sm text-ink-soft">Total estimado</span>
            <span className="text-2xl font-semibold">{formatCurrency(total)}</span>
          </div>
          {hasQuote && <Alert variant="warning">Itens sob orçamento serão precificados após análise.</Alert>}
          {error && <Alert variant="error">{error}</Alert>}
          <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
            {submitting && <Spinner />}
            {submitting ? 'Enviando pedido...' : 'Confirmar pedido'}
          </button>
          <p className="text-xs text-ink-soft">Depois de confirmar, você paga via PIX e envia o comprovante na página do pedido.</p>
        </aside>
      </form>
    </div>
  );
}
