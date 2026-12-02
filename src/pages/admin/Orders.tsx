import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardList, Search, SlidersHorizontal } from 'lucide-react';
import { PaymentBadge } from '../../components/PaymentBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { formatCurrency, formatDateTime, formatOrderCode } from '../../lib/format';
import { listOrders } from '../../services/ordersService';
import { ORDER_STATUSES, PAYMENT_STATUSES, PAYMENT_STATUS_LABEL, type OrderStatus, type PaymentStatus } from '../../types';

export default function AdminOrders() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const status = (params.get('status') ?? '') as OrderStatus | '';
  const payment = (params.get('pagamento') ?? '') as PaymentStatus | '';
  const from = params.get('de') ?? '';
  const to = params.get('ate') ?? '';
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const { data, loading, error, reload } = useAsync(
    () => listOrders({ status, payment, from, to }),
    [status, payment, from, to],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase().replace('#', '');
    if (!data || !term) return data ?? [];
    return data.filter(
      (o) =>
        String(o.code).includes(term) ||
        o.profiles?.full_name?.toLowerCase().includes(term) ||
        o.profiles?.email?.toLowerCase().includes(term),
    );
  }, [data, search]);

  const activeFilters = [status, payment, from, to].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Pedidos" subtitle="Gerencie status, pagamentos, valores e arquivos dos pedidos." />

      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_190px_150px_150px]">
        {/* Celular: filtros escondidos atrás de um botão para a lista aparecer logo */}
        <div className="relative sm:col-span-2 lg:col-span-1">
          <label className="label" htmlFor="search">Buscar</label>
          <Search className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-ink-faint" />
          <input id="search" className="input pl-9" placeholder="Nº do pedido, cliente ou e-mail" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button
          type="button"
          className="btn-secondary w-full sm:hidden"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {showFilters ? 'Esconder filtros' : `Filtros${activeFilters ? ` (${activeFilters})` : ''}`}
        </button>
        <div className={showFilters ? '' : 'hidden sm:block'}>
          <label className="label" htmlFor="status">Status</label>
          <select id="status" className="input" value={status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Todos</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className={showFilters ? '' : 'hidden sm:block'}>
          <label className="label" htmlFor="payment">Pagamento</label>
          <select id="payment" className="input" value={payment} onChange={(e) => setFilter('pagamento', e.target.value)}>
            <option value="">Todos</option>
            {PAYMENT_STATUSES.map((p) => (
              <option key={p} value={p}>{PAYMENT_STATUS_LABEL[p]}</option>
            ))}
          </select>
        </div>
        <div className={showFilters ? '' : 'hidden sm:block'}>
          <label className="label" htmlFor="from">De</label>
          <input id="from" type="date" className="input" value={from} onChange={(e) => setFilter('de', e.target.value)} />
        </div>
        <div className={showFilters ? '' : 'hidden sm:block'}>
          <label className="label" htmlFor="to">Até</label>
          <input id="to" type="date" className="input" value={to} onChange={(e) => setFilter('ate', e.target.value)} />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Carregando pedidos..." />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="Nenhum pedido encontrado" description="Ajuste os filtros ou aguarde novos pedidos." />
      ) : (
        <>
          {/* Tabela (desktop) */}
          <div className="card hidden overflow-x-auto p-0 md:block">
            <table className="w-full">
              <thead className="border-b border-line bg-muted">
                <tr>
                  <th className="th">Pedido</th>
                  <th className="th">Cliente</th>
                  <th className="th">Data</th>
                  <th className="th">Recebimento</th>
                  <th className="th text-right">Total</th>
                  <th className="th">Pagamento</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => (
                  <tr
                    key={o.id}
                    className={`cursor-pointer border-b border-line/60 last:border-0 hover:bg-brand-50/50 ${o.payment_status === 'em_analise' ? 'bg-blue-50/60' : ''}`}
                    onClick={() => navigate(`/admin/pedidos/${o.id}`)}
                  >
                    <td className="td font-semibold">
                      <Link to={`/admin/pedidos/${o.id}`} onClick={(e) => e.stopPropagation()}>{formatOrderCode(o.code)}</Link>
                    </td>
                    <td className="td">
                      <p className="max-w-[200px] truncate">{o.profiles?.full_name ?? '—'}</p>
                      <p className="max-w-[200px] truncate text-xs text-ink-soft">{o.profiles?.email}</p>
                    </td>
                    <td className="td whitespace-nowrap text-ink-soft">{formatDateTime(o.created_at)}</td>
                    <td className="td">{o.delivery_method === 'entrega' ? 'Entrega' : 'Retirada'}</td>
                    <td className="td whitespace-nowrap text-right font-medium">
                      {formatCurrency(o.total)}
                      {o.has_pending_quote && <span className="block text-xs font-normal text-brand-700">+ orçamento</span>}
                    </td>
                    <td className="td"><PaymentBadge status={o.payment_status} method={o.payment_method} online={o.online_payment} short /></td>
                    <td className="td"><StatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cards (celular) */}
          <ul className="space-y-3 md:hidden">
            {filtered.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/pedidos/${o.id}`} className={`card block ${o.payment_status === 'em_analise' ? 'border-blue-300' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{formatOrderCode(o.code)}</span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <PaymentBadge status={o.payment_status} method={o.payment_method} online={o.online_payment} short />
                      <StatusBadge status={o.status} />
                    </div>
                  </div>
                  <p className="mt-1 truncate text-sm">{o.profiles?.full_name ?? '—'}</p>
                  <div className="mt-2 flex justify-between text-sm text-ink-soft">
                    <span>{formatDateTime(o.created_at)}</span>
                    <span className="font-medium text-ink">{formatCurrency(o.total)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-soft">{filtered.length} pedido(s){data && data.length >= 500 ? ' — exibindo os 500 mais recentes; use os filtros de data.' : ''}</p>
        </>
      )}
    </div>
  );
}
