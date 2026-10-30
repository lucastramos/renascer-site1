import type { OrderStatus } from '../types';

const STYLES: Record<OrderStatus, string> = {
  Recebido: 'bg-gray-100 text-gray-700 ring-gray-200',
  'Em análise': 'bg-blue-50 text-blue-700 ring-blue-200',
  'Aguardando pagamento': 'bg-orange-50 text-orange-700 ring-orange-200',
  'Em produção': 'bg-brand-50 text-brand-700 ring-brand-200',
  Pronto: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Enviado: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  Concluído: 'bg-green-50 text-green-700 ring-green-200',
  Cancelado: 'bg-red-50 text-red-700 ring-red-200',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}>
      {status}
    </span>
  );
}
