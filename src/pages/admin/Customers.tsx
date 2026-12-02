import { useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { formatCurrency, formatDate } from '../../lib/format';
import { listCustomers } from '../../services/customersService';

export default function AdminCustomers() {
  const { data, loading, error, reload } = useAsync(listCustomers, []);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const rows = data ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (c) =>
        c.full_name?.toLowerCase().includes(term) ||
        c.email?.toLowerCase().includes(term) ||
        c.phone?.replace(/\D/g, '').includes(term.replace(/\D/g, '') || '∅'),
    );
  }, [data, search]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Clientes" subtitle={`Clientes cadastrados${data ? ` (${data.length})` : ''}.`} />

      <div className="mb-4 flex justify-end">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-faint" />
          <input className="input pl-9" placeholder="Buscar por nome, e-mail ou telefone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar clientes" />
        </div>
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="Nenhum cliente encontrado" />
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[720px]">
            <thead className="border-b border-line bg-muted">
              <tr>
                <th className="th">Cliente</th>
                <th className="th">Telefone</th>
                <th className="th text-right">Pedidos</th>
                <th className="th text-right">Total gasto</th>
                <th className="th">Último pedido</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="td">
                    <p className="font-medium">{c.full_name ?? '—'}</p>
                    <p className="text-xs text-ink-soft">{c.email}</p>
                    <p className="text-xs text-ink-faint">Desde {formatDate(c.created_at)}</p>
                  </td>
                  <td className="td whitespace-nowrap">{c.phone ?? '—'}</td>
                  <td className="td text-right">{c.ordersCount}</td>
                  <td className="td text-right font-medium">{formatCurrency(c.totalSpent)}</td>
                  <td className="td">{c.lastOrderAt ? formatDate(c.lastOrderAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
