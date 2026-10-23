import { PAYMENT_STATUS_LABEL, type PaymentStatus } from '../types';

const STYLES: Record<PaymentStatus, string> = {
  pendente: 'bg-white/5 text-ink-soft ring-white/10',
  em_analise: 'bg-blue-500/10 text-blue-300 ring-blue-400/25',
  pago: 'bg-green-500/15 text-green-300 ring-green-400/25',
  recusado: 'bg-red-500/10 text-red-300 ring-red-400/20',
  reembolsado: 'bg-purple-500/10 text-purple-300 ring-purple-400/20',
};

const SHORT_LABEL: Record<PaymentStatus, string> = {
  pendente: 'Não pago',
  em_analise: 'Conferir',
  pago: 'Pago',
  recusado: 'Recusado',
  reembolsado: 'Reembolsado',
};

export function PaymentBadge({ status, short = false }: { status: PaymentStatus; short?: boolean }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}>
      {short ? SHORT_LABEL[status] : PAYMENT_STATUS_LABEL[status]}
    </span>
  );
}
