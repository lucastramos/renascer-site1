import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Search, Store, Users, X } from 'lucide-react';
import { Alert, EmptyState, ErrorState, LoadingState, PageHeader, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { getErrorMessage } from '../../lib/errors';
import { formatCurrency, formatDate, parseDecimal } from '../../lib/format';
import { listCustomers, type CustomerRow } from '../../services/customersService';
import { formatDocument, reviewReseller } from '../../services/resellerService';

type Tab = 'todos' | 'pendentes' | 'revendedores';

/** Situação de revendedor do cliente + ações do proprietário. */
function ResellerCell({ customer, onChanged }: { customer: CustomerRow; onChanged: () => void }) {
  const status = customer.reseller_status ?? 'nenhum';
  const [editing, setEditing] = useState(status === 'pendente');
  const [discount, setDiscount] = useState(
    status === 'aprovado' ? String(Number(customer.reseller_discount ?? 0)).replace('.', ',') : '0',
  );
  const [busy, setBusy] = useState<'ok' | 'no' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (approve: boolean) => {
    setError(null);
    const pct = parseDecimal(discount);
    if (approve && (!Number.isFinite(pct) || pct < 0 || pct > 90)) return setError('Desconto entre 0% e 90%.');
    if (!approve && !confirm(status === 'aprovado' ? 'Remover o desconto de revendedor deste cliente?' : 'Recusar este revendedor?')) return;
    setBusy(approve ? 'ok' : 'no');
    try {
      await reviewReseller(customer.id, approve, approve ? pct : 0);
      onChanged();
    } catch (e) {
      setError(getErrorMessage(e));
      setBusy(null);
    }
  };

  const info = (customer.company_name || customer.company_document) && (
    <p className="text-xs text-ink-soft">
      {customer.company_name}
      {customer.company_document && ` · ${formatDocument(customer.company_document)}`}
    </p>
  );

  if (!editing) {
    return (
      <div className="space-y-1">
        {status === 'aprovado' ? (
          <span className="inline-flex rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-200">
            Revendedor{Number(customer.reseller_discount ?? 0) > 0 ? ` −${Number(customer.reseller_discount)}%` : ''}
          </span>
        ) : status === 'recusado' ? (
          <span className="inline-flex rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200">
            Recusado
          </span>
        ) : (
          <span className="text-ink-faint">—</span>
        )}
        {info}
        <button type="button" className="block py-1.5 text-sm font-medium text-brand-700 hover:underline" onClick={() => setEditing(true)}>
          {status === 'aprovado' ? 'Alterar desconto extra' : 'Tornar revendedor'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {status === 'pendente' && (
        <span className="inline-flex rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700 ring-1 ring-inset ring-orange-200">
          Aguardando aprovação
        </span>
      )}
      {info}
      <p className="text-[11px] text-ink-soft">Desconto extra (opcional) — vale nos produtos sem preço de revendedor:</p>
      <div className="flex items-center gap-1.5">
        <div className="relative w-20">
          <input
            className="input py-1.5 pr-6 text-right"
            inputMode="decimal"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            aria-label="Desconto em %"
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-soft">%</span>
        </div>
        <button type="button" className="btn bg-green-600 px-2.5 py-1.5 text-white hover:bg-green-700" disabled={busy !== null} onClick={() => save(true)} title="Aprovar">
          {busy === 'ok' ? <Spinner /> : <Check className="h-4 w-4" />}
        </button>
        {(status === 'pendente' || status === 'aprovado') && (
          <button type="button" className="btn-danger px-2.5 py-1.5" disabled={busy !== null} onClick={() => save(false)} title={status === 'aprovado' ? 'Remover' : 'Recusar'}>
            {busy === 'no' ? <Spinner /> : <X className="h-4 w-4" />}
          </button>
        )}
        {status !== 'pendente' && (
          <button type="button" className="btn-ghost px-2 py-1.5 text-xs" onClick={() => setEditing(false)}>Cancelar</button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export default function AdminCustomers() {
  const { data, loading, error, reload } = useAsync(listCustomers, []);
  const [params, setParams] = useSearchParams();
  const tab = (params.get('aba') as Tab) || 'todos';
  const [search, setSearch] = useState('');

  const pending = data?.filter((c) => c.reseller_status === 'pendente').length ?? 0;
  const resellers = data?.filter((c) => c.reseller_status === 'aprovado').length ?? 0;
  const hasResellerColumns = !!data?.length && data[0].reseller_status !== undefined;

  const filtered = useMemo(() => {
    let rows = data ?? [];
    if (tab === 'pendentes') rows = rows.filter((c) => c.reseller_status === 'pendente');
    if (tab === 'revendedores') rows = rows.filter((c) => c.reseller_status === 'aprovado');
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (c) =>
        c.full_name?.toLowerCase().includes(term) ||
        c.email?.toLowerCase().includes(term) ||
        c.company_name?.toLowerCase().includes(term) ||
        c.phone?.replace(/\D/g, '').includes(term.replace(/\D/g, '') || '∅'),
    );
  }, [data, search, tab]);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'todos', label: `Todos${data ? ` (${data.length})` : ''}` },
    { id: 'pendentes', label: `Revendedores aguardando (${pending})` },
    { id: 'revendedores', label: `Revendedores (${resellers})` },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Clientes" subtitle="Clientes cadastrados e revendedores com desconto." />

      {data && data.length > 0 && !hasResellerColumns && (
        <div className="mb-4">
          <Alert variant="warning">
            Para usar a área do revendedor, rode o arquivo <code>supabase/003_lojistas.sql</code> no SQL Editor do Supabase.
          </Alert>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setParams(t.id === 'todos' ? {} : { aba: t.id }, { replace: true })}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                tab === t.id ? 'bg-white text-ink shadow-card' : 'text-ink-soft hover:text-ink'
              } ${t.id === 'pendentes' && pending > 0 && tab !== t.id ? 'text-orange-700' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-faint" />
          <input className="input pl-9" placeholder="Buscar por nome, e-mail, loja ou telefone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar clientes" />
        </div>
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={tab === 'todos' ? <Users className="h-6 w-6" /> : <Store className="h-6 w-6" />}
          title={tab === 'pendentes' ? 'Nenhum revendedor aguardando aprovação' : 'Nenhum cliente encontrado'}
        />
      ) : (
        <>
        {/* Celular: um cartão por cliente */}
        <div className="space-y-3 md:hidden">
          {filtered.map((c) => (
            <article key={c.id} className={`card space-y-3 ${c.reseller_status === 'pendente' ? 'border-orange-200 bg-orange-50/50' : ''}`}>
              <div>
                <p className="font-semibold">{c.full_name ?? '—'}</p>
                <p className="break-all text-sm text-ink-soft">{c.email}</p>
                {c.phone && (
                  <a href={`tel:${c.phone.replace(/\D/g, '')}`} className="mt-0.5 inline-block py-1 text-sm font-medium text-brand-700">
                    {c.phone}
                  </a>
                )}
              </div>
              <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted px-3 py-2.5 text-center">
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-ink-soft">Pedidos</dt>
                  <dd className="font-semibold">{c.ordersCount}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-ink-soft">Total</dt>
                  <dd className="font-semibold">{formatCurrency(c.totalSpent)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-ink-soft">Último</dt>
                  <dd className="font-semibold">{c.lastOrderAt ? formatDate(c.lastOrderAt) : '—'}</dd>
                </div>
              </dl>
              {hasResellerColumns && (
                <div className="border-t border-line pt-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Revendedor</p>
                  <ResellerCell key={`m-${c.id}-${c.reseller_status}-${c.reseller_discount}`} customer={c} onChanged={reload} />
                </div>
              )}
            </article>
          ))}
        </div>

        {/* Computador: tabela */}
        <div className="card hidden overflow-x-auto p-0 md:block">
          <table className="w-full min-w-[860px]">
            <thead className="border-b border-line bg-muted">
              <tr>
                <th className="th">Cliente</th>
                <th className="th">Telefone</th>
                <th className="th text-right">Pedidos</th>
                <th className="th text-right">Total gasto</th>
                <th className="th">Último pedido</th>
                <th className="th">Revendedor</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className={`border-b border-line/60 align-top last:border-0 ${c.reseller_status === 'pendente' ? 'bg-orange-50/50' : ''}`}>
                  <td className="td">
                    <p className="font-medium">{c.full_name ?? '—'}</p>
                    <p className="text-xs text-ink-soft">{c.email}</p>
                    <p className="text-xs text-ink-faint">Desde {formatDate(c.created_at)}</p>
                  </td>
                  <td className="td whitespace-nowrap">{c.phone ?? '—'}</td>
                  <td className="td text-right">{c.ordersCount}</td>
                  <td className="td text-right font-medium">{formatCurrency(c.totalSpent)}</td>
                  <td className="td">{c.lastOrderAt ? formatDate(c.lastOrderAt) : '—'}</td>
                  <td className="td">
                    {hasResellerColumns ? (
                      <ResellerCell key={`${c.id}-${c.reseller_status}-${c.reseller_discount}`} customer={c} onChanged={reload} />
                    ) : (
                      <span className="text-ink-faint">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
