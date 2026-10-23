import type { OrderStatus } from '../types';

const STYLES: Record<OrderStatus, string> = {
  Recebido: 'bg-white/5 text-ink-soft ring-white/10',
  'Em análise': 'bg-blue-500/10 text-blue-300 ring-blue-400/20',
  'Aguardando pagamento': 'bg-orange-500/10 text-orange-300 ring-orange-400/20',
  'Em produção': 'bg-brand-400/15 text-brand-700 ring-brand-400/30',
  Pronto: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/20',
  Enviado: 'bg-indigo-500/10 text-indigo-300 ring-indigo-400/20',
  Concluído: 'bg-green-500/15 text-green-300 ring-green-400/25',
  Cancelado: 'bg-red-500/10 text-red-300 ring-red-400/20',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}>
      {status}
    </span>
  );
}
