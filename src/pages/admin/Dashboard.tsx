import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CalendarDays, CircleDollarSign, FileCheck2, Receipt, ShoppingBag, Store, TriangleAlert } from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { Alert, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { addDays, endOfDay, parseInputDate, startOfDay, startOfMonth, toInputDate } from '../../lib/dates';
import { formatCurrency, formatNumber } from '../../lib/format';
import { computeMetrics, fetchOrdersForMetrics, revenueBetween } from '../../services/metricsService';
import { countProofsToReview } from '../../services/ordersService';
import { countPendingResellers } from '../../services/resellerService';

const GOLD = '#C29227';
const BAR = '#C9962B';
const TOOLTIP = { borderRadius: 12, borderColor: '#E7E4DE', background: '#FFFFFF', color: '#1A1A1A' };
const compactCurrency = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact' }).format(v);

function Kpi({ label, value, hint, icon: Icon }: { label: string; value: string; hint?: string; icon: typeof Receipt }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-soft">{label}</p>
        <Icon className="h-4 w-4 text-brand-600" />
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export default function Dashboard() {
  const [from, setFrom] = useState(() => toInputDate(addDays(new Date(), -29)));
  const [to, setTo] = useState(() => toInputDate(new Date()));
  const fromDate = startOfDay(parseInputDate(from));
  const toDate = endOfDay(parseInputDate(to));
  const rangeValid = from !== '' && to !== '' && fromDate <= toDate;

  // Faturamento fixo: hoje, últimos 7 dias e mês atual
  const fixed = useAsync(async () => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const weekStart = startOfDay(addDays(now, -6));
    const start = monthStart < weekStart ? monthStart : weekStart;
    const orders = await fetchOrdersForMetrics(start, endOfDay(now));
    return {
      today: revenueBetween(orders, startOfDay(now), endOfDay(now)),
      week: revenueBetween(orders, weekStart, endOfDay(now)),
      month: revenueBetween(orders, monthStart, endOfDay(now)),
    };
  }, []);

  // Comprovantes enviados pelos clientes que ainda não foram conferidos
  const proofs = useAsync(countProofsToReview, []);
  // Revendedores aguardando aprovação (vazio se a migração 003 ainda não foi rodada)
  const resellers = useAsync(countPendingResellers, []);

  // Métricas do período filtrado
  const range = useAsync(
    () => (rangeValid ? fetchOrdersForMetrics(fromDate, toDate) : Promise.resolve([])),
    [from, to],
  );
  const metrics = useMemo(
    () => (range.data && rangeValid ? computeMetrics(range.data, fromDate, toDate) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range.data],
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Dashboard" subtitle="Métricas de vendas. Pedidos cancelados não entram no faturamento." />

      {!!proofs.data && proofs.data > 0 && (
        <Link
          to="/admin/pedidos?pagamento=em_analise"
          className="mb-6 flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-5 py-4 text-blue-800 transition hover:border-blue-300"
        >
          <FileCheck2 className="h-5 w-5 shrink-0" />
          <span className="flex-1 text-sm">
            <strong>{proofs.data}</strong> comprovante{proofs.data > 1 ? 's' : ''} de pagamento aguardando conferência
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold">
            Conferir <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      )}

      {!!resellers.data && resellers.data > 0 && (
        <Link
          to="/admin/clientes?aba=pendentes"
          className="mb-6 flex items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 px-5 py-4 text-orange-800 transition hover:border-orange-300"
        >
          <Store className="h-5 w-5 shrink-0" />
          <span className="flex-1 text-sm">
            <strong>{resellers.data}</strong> pedido{resellers.data > 1 ? 's' : ''} de cadastro de revendedor aguardando aprovação
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold">
            Ver <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      )}

      {fixed.error ? (
        <ErrorState message={fixed.error} onRetry={fixed.reload} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Faturamento hoje" icon={CircleDollarSign} value={fixed.loading ? '...' : formatCurrency(fixed.data?.today)} />
          <Kpi label="Últimos 7 dias" icon={CalendarDays} value={fixed.loading ? '...' : formatCurrency(fixed.data?.week)} />
          <Kpi label="Mês atual" icon={Receipt} value={fixed.loading ? '...' : formatCurrency(fixed.data?.month)} />
        </div>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="text-lg font-semibold">Período</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="from">De</label>
            <input id="from" type="date" className="input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="to">Até</label>
            <input id="to" type="date" className="input" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </div>

      {!rangeValid ? (
        <div className="mt-4">
          <Alert variant="error">A data inicial deve ser anterior ou igual à data final.</Alert>
        </div>
      ) : range.loading ? (
        <LoadingState label="Calculando métricas..." />
      ) : range.error ? (
        <div className="mt-4">
          <ErrorState message={range.error} onRetry={range.reload} />
        </div>
      ) : metrics ? (
        <div className="mt-4 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Faturamento no período" icon={CircleDollarSign} value={formatCurrency(metrics.revenue)} />
            <Kpi label="Pedidos" icon={ShoppingBag} value={formatNumber(metrics.orders)} hint={metrics.canceled ? `${metrics.canceled} cancelado(s)` : undefined} />
            <Kpi label="Ticket médio" icon={Receipt} value={formatCurrency(metrics.ticket)} />
            <Kpi label="Aguardando orçamento" icon={TriangleAlert} value={formatNumber(metrics.pendingQuotes)} hint="pedidos com itens sem preço" />
          </div>

          <section className="card">
            <h3 className="mb-4 font-semibold">Vendas por dia</h3>
            {metrics.orders === 0 ? (
              <p className="py-10 text-center text-sm text-ink-soft">Nenhuma venda no período.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={metrics.daily} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#ECE9E3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#6B665D' }} tickLine={false} axisLine={false} minTickGap={16} />
                    <YAxis tickFormatter={compactCurrency} tick={{ fontSize: 12, fill: '#6B665D' }} tickLine={false} axisLine={false} width={70} />
                    <Tooltip
                      formatter={(v, name) => (name === 'faturamento' ? [formatCurrency(Number(v)), 'Faturamento'] : [v, 'Pedidos'])}
                      contentStyle={TOOLTIP}
                    />
                    <Line type="monotone" dataKey="faturamento" stroke={GOLD} strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card">
              <h3 className="mb-4 font-semibold">Faturamento por categoria</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.byCategory} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#ECE9E3" vertical={false} />
                    <XAxis dataKey="categoria" tick={{ fontSize: 12, fill: '#6B665D' }} tickLine={false} axisLine={false} />
                    <YAxis tickFormatter={compactCurrency} tick={{ fontSize: 12, fill: '#6B665D' }} tickLine={false} axisLine={false} width={70} />
                    <Tooltip formatter={(v) => [formatCurrency(Number(v)), 'Faturamento']} cursor={{ fill: 'rgba(212,165,55,0.10)' }} contentStyle={TOOLTIP} />
                    <Bar dataKey="faturamento" fill={BAR} radius={[6, 6, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-xs text-ink-soft">Itens ainda sem preço (orçamento) não somam até serem precificados.</p>
            </section>

            <section className="card">
              <h3 className="mb-4 font-semibold">Produtos mais vendidos</h3>
              {metrics.topProducts.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-soft">Sem vendas no período.</p>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="th px-0">Produto</th>
                      <th className="th text-right">Qtd.</th>
                      <th className="th px-0 text-right">Faturamento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.topProducts.map((p, i) => (
                      <tr key={p.name} className="border-b border-line/60 last:border-0">
                        <td className="td px-0">
                          <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{i + 1}</span>
                          {p.name}
                        </td>
                        <td className="td text-right">{formatNumber(p.quantity)}</td>
                        <td className="td px-0 text-right font-medium">{formatCurrency(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section className="card">
            <h3 className="mb-4 font-semibold">Pedidos por status</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {metrics.byStatus.map((s) => (
                <Link
                  key={s.status}
                  to={`/admin/pedidos?status=${encodeURIComponent(s.status)}&de=${from}&ate=${to}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5 transition hover:border-brand-300"
                >
                  <StatusBadge status={s.status} />
                  <span className="font-semibold">{s.total}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
