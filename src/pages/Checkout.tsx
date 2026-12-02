import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banknote, CreditCard, Home, MapPin, QrCode, Settings2, ShoppingCart, Store, TicketPercent, X } from 'lucide-react';
import { Alert, EmptyState, PageHeader, Spinner } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { getErrorMessage } from '../lib/errors';
import { formatCurrency, formatNumber, parseDecimal } from '../lib/format';
import { itemName, itemSubtotal } from '../lib/pricing';
import { addressToText, listAddresses, type Address } from '../services/addressesService';
import { checkCoupon, clearSavedCoupon, getSavedCoupon, normalizeCode } from '../services/couponsService';
import { createOrder } from '../services/ordersService';
import { paymentsEnabled } from '../services/paymentService';
import type { DeliveryMethod, PaymentMethod } from '../types';

const OPTIONS: { value: DeliveryMethod; label: string; description: string; icon: typeof Store }[] = [
  { value: 'retirada', label: 'Retirada', description: 'Retire no local quando estiver pronto.', icon: Store },
  { value: 'entrega', label: 'Entrega', description: 'Receba no endereço informado.', icon: MapPin },
];

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string; icon: typeof Store }[] = [
  { value: 'pix', label: 'Pix', icon: QrCode },
  { value: 'cartao_credito', label: 'Cartão de crédito', icon: CreditCard },
  { value: 'cartao_debito', label: 'Cartão de débito', icon: CreditCard },
  { value: 'dinheiro', label: 'Dinheiro', icon: Banknote },
];

type AppliedCoupon = { code: string; percent: number };

export default function Checkout() {
  const { items, total, hasQuote, clear } = useCart();
  const navigate = useNavigate();
  const [method, setMethod] = useState<DeliveryMethod>('retirada');
  const [address, setAddress] = useState('');
  const { session } = useAuth();

  // Endereços salvos na conta (supabase/010_enderecos.sql)
  const [saved, setSaved] = useState<Address[]>([]);
  const [addrChoice, setAddrChoice] = useState<string>('outro');
  useEffect(() => {
    const uid = session?.user.id;
    if (!uid) return;
    listAddresses(uid)
      .then((list) => {
        setSaved(list);
        if (list.length) setAddrChoice(list[0].id); // o principal vem primeiro
      })
      .catch(() => setSaved([])); // tabela ainda não existe: usa só o campo de texto
  }, [session?.user.id]);
  const chosenAddress = saved.find((a) => a.id === addrChoice) ?? null;
  const deliveryText = chosenAddress ? addressToText(chosenAddress) : address;
  const [notes, setNotes] = useState('');
  const [payment, setPayment] = useState<PaymentMethod>('pix');
  const [changeFor, setChangeFor] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const applyCoupon = async (raw: string, silent = false) => {
    const code = normalizeCode(raw);
    if (code.length < 3) {
      if (!silent) setCouponError('Digite o código do cupom.');
      return;
    }
    setCouponBusy(true);
    setCouponError(null);
    try {
      const c = await checkCoupon(code);
      setCoupon(c);
      setCouponInput(c.code);
    } catch (err) {
      setCoupon(null);
      setCouponInput(code);
      setCouponError(getErrorMessage(err));
      // Cupom salvo pelo link que não vale mais: esquece para não insistir
      if (silent) clearSavedCoupon();
    } finally {
      setCouponBusy(false);
    }
  };

  // Cupom que veio do link do influenciador (?cupom=CODIGO)
  useEffect(() => {
    const saved = getSavedCoupon();
    if (saved) void applyCoupon(saved, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const discount = coupon ? Math.round(total * coupon.percent) / 100 : 0;
  const finalTotal = total - discount;
  const whereToPay = method === 'entrega' ? 'na entrega' : 'na retirada';

  const removeCoupon = () => {
    setCoupon(null);
    setCouponInput('');
    setCouponError(null);
    clearSavedCoupon();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (method === 'entrega' && deliveryText.trim().length < 10) {
      setError('Informe o endereço completo para entrega (rua, número, bairro e cidade).');
      return;
    }
    let change: number | null = null;
    if (!paymentsEnabled && payment === 'dinheiro' && changeFor.trim()) {
      change = parseDecimal(changeFor);
      if (!Number.isFinite(change) || change <= 0) {
        setError('Informe um valor válido para o troco (ou deixe em branco).');
        return;
      }
      if (!hasQuote && change < finalTotal) {
        setError(`O troco precisa ser para um valor maior que o total (${formatCurrency(finalTotal)}).`);
        return;
      }
      change = Math.round(change * 100) / 100;
    }
    setSubmitting(true);
    try {
      const orderId = await createOrder({
        deliveryMethod: method,
        deliveryAddress: method === 'entrega' ? deliveryText : '',
        notes,
        items,
        coupon: coupon?.code ?? null,
        // Pagamento online: a forma real (Pix/cartão) é gravada quando o cliente paga
        paymentMethod: paymentsEnabled ? 'pix' : payment,
        changeFor: change,
      });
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
            {method === 'entrega' && saved.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="label mb-0">Entregar em</p>
                  <Link to="/enderecos?voltar=checkout" className="inline-flex items-center gap-1 py-1 text-xs font-medium text-brand-700 hover:underline">
                    <Settings2 className="h-3.5 w-3.5" /> Gerenciar endereços
                  </Link>
                </div>
                {saved.map((a) => (
                  <label
                    key={a.id}
                    className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm transition ${
                      addrChoice === a.id ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400' : 'border-line hover:border-line-strong'
                    }`}
                  >
                    <input type="radio" name="addr" className="mt-1 h-4 w-4 shrink-0 accent-brand-500" checked={addrChoice === a.id} onChange={() => setAddrChoice(a.id)} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Home className="h-3.5 w-3.5 text-brand-600" /> {a.label || 'Endereço'}
                        {a.is_default && <span className="rounded-full bg-gold px-1.5 py-px text-[10px] font-bold uppercase text-black">Principal</span>}
                      </span>
                      <span className="block break-words text-ink-soft">{addressToText(a)}</span>
                    </span>
                  </label>
                ))}
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${
                    addrChoice === 'outro' ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400' : 'border-line hover:border-line-strong'
                  }`}
                >
                  <input type="radio" name="addr" className="h-4 w-4 shrink-0 accent-brand-500" checked={addrChoice === 'outro'} onChange={() => setAddrChoice('outro')} />
                  <span className="font-medium">Outro endereço</span>
                </label>
              </div>
            )}
            {method === 'entrega' && !chosenAddress && (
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
                {saved.length === 0 && (
                  <Link to="/enderecos?novo=1&voltar=checkout" className="mt-1.5 inline-flex items-center gap-1 py-1 text-xs font-medium text-brand-700 hover:underline">
                    <MapPin className="h-3.5 w-3.5" /> Salvar um endereço na minha conta
                  </Link>
                )}
              </div>
            )}
            {method === 'entrega' && (
              <p className="text-xs text-ink-soft">O valor do frete, se houver, é combinado com a equipe.</p>
            )}
          </fieldset>

          {paymentsEnabled ? (
            <section className="card space-y-3">
              <h2 className="font-semibold">Pagamento</h2>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Pix', icon: QrCode },
                  { label: 'Cartão de crédito', icon: CreditCard },
                  { label: 'Cartão de débito', icon: CreditCard },
                ].map((o) => (
                  <span key={o.label} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-medium">
                    <o.icon className="h-4 w-4 text-brand-700" /> {o.label}
                  </span>
                ))}
              </div>
              <p className="text-sm text-ink-soft">
                {hasQuote
                  ? 'Depois que definirmos o valor dos itens sob orçamento, você paga pelo site na página do pedido.'
                  : 'Ao confirmar, você vai para a página do pedido e paga ali mesmo, pelo site (Mercado Pago). A produção começa assim que o pagamento for aprovado.'}
              </p>
            </section>
          ) : (
          <fieldset className="card space-y-4">
            <legend className="sr-only">Forma de pagamento</legend>
            <h2 className="font-semibold">Como você quer pagar?</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PAYMENT_OPTIONS.map((o) => (
                <label
                  key={o.value}
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-sm font-medium transition ${
                    payment === o.value ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400' : 'border-line hover:border-line-strong'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value={o.value}
                    checked={payment === o.value}
                    onChange={() => setPayment(o.value)}
                    className="sr-only"
                  />
                  <o.icon className="h-5 w-5 text-brand-700" />
                  {o.label}
                </label>
              ))}
            </div>
            <p className="text-sm text-ink-soft">
              {payment === 'pix'
                ? 'Depois de confirmar, você paga via Pix e envia o comprovante na página do pedido. A produção começa quando o pagamento for confirmado.'
                : payment === 'dinheiro'
                  ? `Você paga em dinheiro ${whereToPay}.`
                  : `Você paga com cartão ${whereToPay}, na maquininha.`}
            </p>
            {payment === 'dinheiro' && (
              <div className="max-w-xs">
                <label className="label" htmlFor="change">
                  Precisa de troco para quanto? (opcional)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-soft">R$</span>
                  <input
                    id="change"
                    className="input pl-10"
                    inputMode="decimal"
                    placeholder="Ex.: 100,00"
                    value={changeFor}
                    onChange={(e) => setChangeFor(e.target.value.replace(/[^0-9,.]/g, ''))}
                    maxLength={10}
                  />
                </div>
              </div>
            )}
          </fieldset>
          )}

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
              const sub = itemSubtotal(i);
              return (
                <li key={i.localId} className="flex justify-between gap-3">
                  <span className="text-ink-soft">
                    {formatNumber(i.quantity)}× {itemName(i)}
                  </span>
                  <span className="shrink-0">{sub != null ? formatCurrency(sub) : 'Orçamento'}</span>
                </li>
              );
            })}
          </ul>

          <div className="border-t border-line pt-4">
              {coupon ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800 ring-1 ring-inset ring-green-200">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <TicketPercent className="h-4 w-4" /> {coupon.code} aplicado (−{formatNumber(coupon.percent)}%)
                  </span>
                  <button type="button" className="rounded p-1 hover:bg-green-100" onClick={removeCoupon} aria-label="Remover cupom">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <label className="label" htmlFor="coupon">
                    Cupom de desconto
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="coupon"
                      className="input font-mono uppercase"
                      placeholder="CÓDIGO"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(normalizeCode(e.target.value));
                        setCouponError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void applyCoupon(couponInput);
                        }
                      }}
                      maxLength={30}
                    />
                    <button
                      type="button"
                      className="btn-secondary shrink-0"
                      disabled={couponBusy || !couponInput}
                      onClick={() => void applyCoupon(couponInput)}
                    >
                      {couponBusy && <Spinner />} Aplicar
                    </button>
                  </div>
                  {couponError && <p className="mt-1.5 text-xs text-red-700">{couponError}</p>}
                </>
              )}
          </div>

          <div className="space-y-1.5 border-t border-line pt-4">
            {coupon && (
              <>
                <div className="flex justify-between text-sm text-ink-soft">
                  <span>Subtotal</span>
                  <span>{formatCurrency(total)}</span>
                </div>
                <div className="flex justify-between text-sm font-medium text-green-700">
                  <span>Desconto do cupom</span>
                  <span>−{formatCurrency(discount)}</span>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-ink-soft">Total estimado</span>
              <span className="text-2xl font-semibold">{formatCurrency(finalTotal)}</span>
            </div>
          </div>
          {hasQuote && (
            <Alert variant="warning">
              Itens sob orçamento serão precificados após análise{coupon ? ' (o cupom também vale para eles)' : ''}.
            </Alert>
          )}
          {error && <Alert variant="error">{error}</Alert>}
          <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
            {submitting && <Spinner />}
            {submitting ? 'Enviando pedido...' : paymentsEnabled && !hasQuote ? 'Confirmar e ir para o pagamento' : 'Confirmar pedido'}
          </button>
        </aside>
      </form>
    </div>
  );
}
