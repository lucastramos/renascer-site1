import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, ShoppingCart, Store, TicketPercent, X } from 'lucide-react';
import { Alert, EmptyState, PageHeader, Spinner } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { getErrorMessage } from '../lib/errors';
import { formatCurrency, formatNumber } from '../lib/format';
import { calcSubtotal } from '../lib/pricing';
import { createOrder } from '../services/ordersService';
import { checkCoupon, clearSavedCoupon, getSavedCoupon, normalizeCode } from '../services/couponsService';
import type { DeliveryMethod } from '../types';

const OPTIONS: { value: DeliveryMethod; label: string; description: string; icon: typeof Store }[] = [
  { value: 'retirada', label: 'Retirada', description: 'Retire no local quando estiver pronto.', icon: Store },
  { value: 'entrega', label: 'Entrega', description: 'Receba no endereço informado.', icon: MapPin },
];

export default function Checkout() {
  const { items, total, hasQuote, clear } = useCart();
  const { priceTier } = useAuth();
  const navigate = useNavigate();
  const [method, setMethod] = useState<DeliveryMethod>('retirada');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Cupom de desconto (parcerias com influenciadores)
  const [couponInput, setCouponInput] = useState(() => getSavedCoupon() ?? '');
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const applyCoupon = async (raw = couponInput, silent = false) => {
    const code = normalizeCode(raw);
    if (code.length < 3) return setCouponError(silent ? null : 'Digite o código do cupom.');
    setCouponError(null);
    setCheckingCoupon(true);
    try {
      const c = await checkCoupon(code);
      setCoupon(c);
      setCouponInput(c.code);
    } catch (err) {
      setCoupon(null);
      if (!silent) setCouponError(getErrorMessage(err));
      else clearSavedCoupon();
    } finally {
      setCheckingCoupon(false);
    }
  };

  // Veio pelo link do influenciador: aplica sozinho
  useEffect(() => {
    const saved = getSavedCoupon();
    if (saved && !priceTier.reseller) void applyCoupon(saved, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceTier.reseller]);

  const discount = coupon ? Math.round(total * coupon.percent) / 100 : 0;
  const finalTotal = Math.round((total - discount) * 100) / 100;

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
      const orderId = await createOrder({ deliveryMethod: method, deliveryAddress: address, notes, items, coupon: coupon?.code ?? null });
      clear();
      clearSavedCoupon();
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
              const sub = calcSubtotal(i.product, i.width_m, i.height_m, i.quantity, priceTier);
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
          {!priceTier.reseller && (
            <div className="border-t border-line pt-4">
              {coupon ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-green-200 bg-green-50 px-3 py-2.5">
                  <span className="flex items-center gap-2 text-sm font-medium text-green-800">
                    <TicketPercent className="h-4 w-4" /> {coupon.code} — {coupon.percent}% de desconto
                  </span>
                  <button
                    type="button"
                    className="rounded-lg p-1 text-green-800 hover:bg-green-100"
                    title="Remover cupom"
                    onClick={() => {
                      setCoupon(null);
                      setCouponInput('');
                      clearSavedCoupon();
                    }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <label className="label" htmlFor="coupon">Cupom de desconto</label>
                  <div className="flex gap-2">
                    <input
                      id="coupon"
                      className="input uppercase placeholder:normal-case"
                      placeholder="Digite seu cupom"
                      value={couponInput}
                      maxLength={30}
                      autoComplete="off"
                      onChange={(e) => {
                        setCouponInput(normalizeCode(e.target.value));
                        setCouponError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void applyCoupon();
                        }
                      }}
                    />
                    <button type="button" className="btn-secondary shrink-0 px-4" onClick={() => void applyCoupon()} disabled={checkingCoupon}>
                      {checkingCoupon ? <Spinner /> : 'Aplicar'}
                    </button>
                  </div>
                  {couponError && <p className="mt-1.5 text-xs text-red-600">{couponError}</p>}
                </>
              )}
            </div>
          )}
          <div className="space-y-1.5 border-t border-line pt-4">
            {coupon && (
              <>
                <div className="flex justify-between text-sm text-ink-soft">
                  <span>Subtotal</span>
                  <span>{formatCurrency(total)}</span>
                </div>
                <div className="flex justify-between text-sm font-medium text-green-700">
                  <span>Desconto ({coupon.percent}%)</span>
                  <span>−{formatCurrency(discount)}</span>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-ink-soft">Total estimado</span>
              <span className="text-2xl font-semibold">{formatCurrency(finalTotal)}</span>
            </div>
            {coupon && hasQuote && (
              <p className="text-xs text-ink-soft">O desconto também vale para os itens sob orçamento.</p>
            )}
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
