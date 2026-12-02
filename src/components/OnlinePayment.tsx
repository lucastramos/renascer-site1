import { useEffect, useState } from 'react';
import { Check, Copy, CreditCard, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrency, formatDateTime } from '../lib/format';
import { supabase } from '../lib/supabase';
import { loadMercadoPago, payOrder, type BrickController, type PixData } from '../services/paymentService';
import type { Order } from '../types';
import { Alert } from './ui';

const pixFromOrder = (o: Order): PixData | null =>
  o.mp_status === 'pending' && o.pix_qr_code && (!o.pix_expires_at || new Date(o.pix_expires_at) > new Date())
    ? { qr_code: o.pix_qr_code, qr_code_base64: o.pix_qr_base64 ?? null, expires_at: o.pix_expires_at ?? null }
    : null;

/** Confere de tempos em tempos se o pagamento caiu (o aviso do Mercado Pago atualiza o pedido). */
function useWaitForPayment(orderId: string, active: boolean, onPaid: () => void) {
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(async () => {
      const { data } = await supabase.from('orders').select('payment_status').eq('id', orderId).maybeSingle();
      if (data?.payment_status === 'pago') {
        window.clearInterval(timer);
        onPaid();
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [orderId, active, onPaid]);
}

function PixView({ pix, onOtherMethod }: { pix: PixData; onOtherMethod: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pix.qr_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* sem permissão: o cliente seleciona o código manualmente */
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-white p-4 sm:flex-row sm:items-start">
        {pix.qr_code_base64 && (
          <img src={`data:image/png;base64,${pix.qr_code_base64}`} alt="QR Code do Pix" className="h-48 w-48 shrink-0 rounded-lg border border-line" />
        )}
        <div className="w-full min-w-0 space-y-3 text-sm">
          <p className="font-semibold">Pague com Pix</p>
          <ol className="list-decimal space-y-1 pl-4 text-ink-soft">
            <li>Abra o app do seu banco e escolha Pix.</li>
            <li>Leia o QR Code ou use o Pix copia e cola.</li>
            <li>Confirme o pagamento. Esta página atualiza sozinha.</li>
          </ol>
          <div className="flex flex-col gap-2">
            <code className="max-h-20 overflow-y-auto break-all rounded-lg border border-line bg-muted px-3 py-2 text-xs">{pix.qr_code}</code>
            <button type="button" className="btn-primary" onClick={copy}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Código copiado!' : 'Copiar código Pix'}
            </button>
          </div>
          {pix.expires_at && <p className="text-xs text-ink-faint">Válido até {formatDateTime(pix.expires_at)}.</p>}
        </div>
      </div>
      <p className="flex items-center gap-2 text-sm text-ink-soft">
        <Loader2 className="h-4 w-4 animate-spin text-brand-600" /> Aguardando o pagamento...
      </p>
      <button type="button" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline" onClick={onOtherMethod}>
        <CreditCard className="h-4 w-4" /> Prefiro pagar com cartão
      </button>
    </div>
  );
}

/**
 * Pagamento pelo site: formulário do Mercado Pago (crédito, débito e Pix).
 * Quem confirma o pagamento é o servidor; aqui só mostramos o resultado.
 */
export function OnlinePayment({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const { session } = useAuth();
  const [pix, setPix] = useState<PixData | null>(() => pixFromOrder(order));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    order.mp_status === 'in_process' ? 'Seu pagamento está em análise pelo Mercado Pago. Avisaremos aqui assim que for aprovado.' : null,
  );
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0); // remonta o formulário depois de uma recusa

  const amount = Math.round(Number(order.total) * 100) / 100;
  const containerId = `mp-pagamento-${order.id}`;
  const waiting = Boolean(pix) || Boolean(notice);

  useWaitForPayment(order.id, waiting, onChanged);

  useEffect(() => {
    if (pix) return;
    let controller: BrickController | null = null;
    let cancelled = false;
    setLoading(true);

    loadMercadoPago()
      .then((mp) =>
        mp.bricks().create('payment', containerId, {
          initialization: { amount, payer: { email: session?.user.email ?? '' } },
          customization: {
            paymentMethods: { creditCard: 'all', debitCard: 'all', bankTransfer: ['pix'], maxInstallments: 12 },
            visual: { style: { theme: 'default', customVariables: { baseColor: '#b8862a' } } },
          },
          callbacks: {
            onReady: () => !cancelled && setLoading(false),
            onError: (e: { type?: string; message?: string }) => {
              console.error('Mercado Pago', e);
              if (e?.type === 'critical') setError('O formulário de pagamento não carregou. Recarregue a página.');
            },
            onSubmit: async ({ formData }: { formData: unknown }) => {
              setError(null);
              try {
                const r = await payOrder(order.id, formData);
                if (r.status === 'approved') {
                  onChanged();
                } else if (r.pix) {
                  setPix(r.pix);
                } else if (r.status === 'in_process' || r.status === 'pending') {
                  setNotice('Seu pagamento está em análise pelo Mercado Pago. Avisaremos aqui assim que for aprovado.');
                } else {
                  setError(r.message ?? 'Pagamento recusado. Tente outro cartão ou pague com Pix.');
                  setAttempt((n) => n + 1);
                }
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Não foi possível processar o pagamento.');
                setAttempt((n) => n + 1);
              }
            },
          },
        }),
      )
      .then((c) => {
        controller = c;
        if (cancelled) c.unmount();
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setError(e.message);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller?.unmount();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pix, attempt, amount, containerId]);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3 rounded-xl bg-muted p-4">
        <span className="text-sm text-ink-soft">Valor a pagar</span>
        <span className="text-2xl font-semibold">{formatCurrency(order.total)}</span>
      </div>

      {order.payment_status === 'recusado' && order.payment_note && (
        <Alert variant="error">
          <p className="font-semibold">O pagamento anterior não foi aprovado.</p>
          <p className="mt-1">{order.payment_note}</p>
        </Alert>
      )}
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="info">{notice}</Alert>}

      {pix ? (
        <PixView pix={pix} onOtherMethod={() => setPix(null)} />
      ) : (
        <>
          {loading && (
            <p className="flex items-center gap-2 text-sm text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando formas de pagamento...
            </p>
          )}
          <div id={containerId} key={attempt} />
        </>
      )}

      <p className="flex items-center gap-1.5 text-xs text-ink-soft">
        <Lock className="h-3.5 w-3.5" /> Pagamento processado pelo Mercado Pago. Os dados do cartão não passam pelo nosso site.
      </p>
    </div>
  );
}
