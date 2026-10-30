import { PAYMENT_STATUS_LABEL, type PaymentStatus } from '../types';

const STYLES: Record<PaymentStatus, string> = {
  pendente: 'bg-gray-100 text-gray-700 ring-gray-200',
  em_analise: 'bg-blue-50 text-blue-700 ring-blue-200',
  pago: 'bg-green-50 text-green-700 ring-green-200',
  recusado: 'bg-red-50 text-red-700 ring-red-200',
  reembolsado: 'bg-purple-50 text-purple-700 ring-purple-200',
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
