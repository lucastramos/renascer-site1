import type { OrderStatus } from '../types';

const STYLES: Record<OrderStatus, string> = {
  Recebido: 'bg-gray-100 text-gray-700',
  'Em análise': 'bg-blue-50 text-blue-700',
  'Aguardando pagamento': 'bg-orange-50 text-orange-700',
  'Em produção': 'bg-brand-100 text-brand-700',
  Pronto: 'bg-emerald-50 text-emerald-700',
  Enviado: 'bg-indigo-50 text-indigo-700',
  Concluído: 'bg-green-100 text-green-800',
  Cancelado: 'bg-red-50 text-red-700',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STYLES[status]}`}>
      {status}
    </span>
  );
}
