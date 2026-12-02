import { useState, type FormEvent } from 'react';
import { Banknote, Check, Clock, Copy, CreditCard, FileUp, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { config } from '../lib/config';
import { getErrorMessage } from '../lib/errors';
import { formatCurrency, formatDateTime, formatOrderCode } from '../lib/format';
import { whatsappLink } from '../lib/whatsapp';
import { submitPaymentProof } from '../services/ordersService';
import { PROOF_ACCEPT, PROOF_MAX_MB, uploadProof, validateProofFile } from '../services/storageService';
import { paymentMethodLabel, paysOnDelivery, type Order } from '../types';
import { paymentsEnabled } from '../services/paymentService';
import { OnlinePayment } from './OnlinePayment';
import { PaymentBadge } from './PaymentBadge';
import { ProofViewButton } from './ProofViewButton';
import { Alert, Spinner } from './ui';

/** Área do cliente para pagar via PIX e enviar o comprovante. */
export function PaymentCard({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const { session } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [payByPix, setPayByPix] = useState(false);

  if (order.status === 'Cancelado') return null;

  const header = (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-semibold">
        <CreditCard className="h-5 w-5 text-brand-600" /> Pagamento
      </h2>
      <PaymentBadge status={order.payment_status} method={order.payment_method} online={order.online_payment} />
    </div>
  );

  // Ainda há itens sem preço: não dá para pagar
  if (order.has_pending_quote) {
    return (
      <section className="card">
        {header}
        <p className="flex items-start gap-2 text-sm text-ink-soft">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          Estamos calculando o valor dos itens sob orçamento. Assim que o total for definido, o pagamento será liberado aqui.
        </p>
      </section>
    );
  }

  if (order.payment_status === 'pago') {
    return (
      <section className="card">
        {header}
        <Alert variant="success">
          Pagamento de <strong>{formatCurrency(order.total)}</strong> confirmado
          {order.payment_reviewed_at && ` em ${formatDateTime(order.payment_reviewed_at)}`}. Seu pedido já pode entrar em produção.
        </Alert>
      </section>
    );
  }

  if (order.payment_status === 'reembolsado') {
    return (
      <section className="card">
        {header}
        <p className="text-sm text-ink-soft">O valor deste pedido foi reembolsado.</p>
      </section>
    );
  }

  if (order.payment_status === 'em_analise') {
    return (
      <section className="card space-y-4">
        {header}
        <Alert variant="info">
          Recebemos seu comprovante
          {order.payment_proof_uploaded_at && ` em ${formatDateTime(order.payment_proof_uploaded_at)}`}. Assim que conferirmos,
          o pedido segue para produção.
        </Alert>
        {order.payment_proof_path && (
          <ProofViewButton path={order.payment_proof_path} fileName={order.payment_proof_name} />
        )}
      </section>
    );
  }

  // Cartão ou dinheiro: paga na retirada/entrega (pode trocar para Pix se quiser)
  if (paysOnDelivery(order.payment_method, order.online_payment) && order.payment_status === 'pendente' && !payByPix) {
    const where = order.delivery_method === 'entrega' ? 'na entrega' : 'na retirada';
    return (
      <section className="card space-y-4">
        {header}
        <div className="rounded-xl bg-muted p-4">
          <p className="text-sm text-ink-soft">Valor a pagar {where}</p>
          <p className="text-2xl font-semibold">{formatCurrency(order.total)}</p>
          <p className="mt-2 flex items-center gap-2 text-sm">
            {order.payment_method === 'dinheiro' ? <Banknote className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}
            {paymentMethodLabel(order.payment_method)}
            {order.payment_method === 'dinheiro' && order.change_for != null && ` · troco para ${formatCurrency(order.change_for)}`}
          </p>
        </div>
        <p className="text-sm text-ink-soft">Não precisa pagar agora. Vamos produzir seu pedido e você paga {where}.</p>
        {config.pixKey && (
          <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setPayByPix(true)}>
            Prefiro pagar agora por Pix
          </button>
        )}
      </section>
    );
  }

  // Pagamento pelo site (Mercado Pago): Pix, crédito ou débito
  if (paymentsEnabled) {
    return (
      <section className="card">
        {header}
        <OnlinePayment order={order} onChanged={onChanged} />
      </section>
    );
  }

  // Sem Mercado Pago configurado: Pix pela chave + envio do comprovante
  const copyPix = async () => {
    try {
      await navigator.clipboard.writeText(config.pixKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* navegador sem permissão: o cliente copia manualmente */
    }
  };

  const handleFile = (f: File | null) => {
    setError(null);
    if (f) {
      const msg = validateProofFile(f);
      if (msg) {
        setFile(null);
        return setError(msg);
      }
    }
    setFile(f);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (!file) return setError('Selecione o arquivo do comprovante.');
    setSending(true);
    setError(null);
    try {
      const path = await uploadProof(session.user.id, order.id, file);
      await submitPaymentProof(order.id, path, file.name);
      setFile(null);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const waHelp = whatsappLink(`Olá! Tenho uma dúvida sobre o pagamento do pedido ${formatOrderCode(order.code)}.`);

  return (
    <section className="card space-y-5">
      {header}

      {order.payment_status === 'recusado' && (
        <Alert variant="error">
          <p className="font-semibold">Seu comprovante não foi aprovado.</p>
          {order.payment_note && <p className="mt-1">Motivo: {order.payment_note}</p>}
          <p className="mt-1">Envie um novo comprovante abaixo.</p>
        </Alert>
      )}

      <div className="rounded-xl bg-muted p-4">
        <p className="text-sm text-ink-soft">Valor a pagar</p>
        <p className="text-2xl font-semibold">{formatCurrency(order.total)}</p>

        {config.pixKey ? (
          <div className="mt-4 space-y-2">
            <p className="text-sm font-medium">Pague via PIX usando a chave:</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <code className="flex-1 break-all rounded-xl border border-line bg-panel px-3.5 py-2.5 text-sm">{config.pixKey}</code>
              <button type="button" className="btn-secondary" onClick={copyPix}>
                {copied ? <Check className="h-4 w-4 text-green-700" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copiado!' : 'Copiar chave'}
              </button>
            </div>
            {config.pixName && <p className="text-xs text-ink-soft">Recebedor: {config.pixName}</p>}
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-soft">
            Combine a forma de pagamento com a nossa equipe{waHelp ? ' pelo WhatsApp' : ''} e envie o comprovante abaixo.
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <span className="label">Comprovante de pagamento</span>
        <label className="input flex cursor-pointer items-center gap-2 text-ink-soft hover:border-brand-400">
          <FileUp className="h-4 w-4 shrink-0" />
          <span className="truncate">{file ? file.name : `PDF, PNG ou JPG (até ${PROOF_MAX_MB} MB)`}</span>
          <input type="file" accept={PROOF_ACCEPT} className="sr-only" onChange={(e) => handleFile(e.target.files?.[0] ?? null)} />
        </label>
        {error && <Alert variant="error">{error}</Alert>}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 text-xs text-ink-soft">
            <ShieldCheck className="h-4 w-4" /> Só você e a nossa equipe têm acesso ao arquivo.
          </p>
          <button type="submit" className="btn-primary" disabled={sending || !file}>
            {sending && <Spinner />}
            {sending ? 'Enviando...' : 'Enviar comprovante'}
          </button>
        </div>
      </form>

      {waHelp && (
        <a href={waHelp} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-medium text-brand-700 hover:underline">
          Dúvidas sobre o pagamento? Fale com a gente no WhatsApp
        </a>
      )}
    </section>
  );
}
