import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Link2, Minus, Plus, TicketPercent, Trash2 } from 'lucide-react';
import { Alert, EmptyState, ErrorState, LoadingState, PageHeader, Spinner } from '../../components/ui';
import { getErrorMessage } from '../../lib/errors';
import { formatCurrency, formatDate } from '../../lib/format';
import {
  couponShareLink,
  createCoupon,
  deleteCoupon,
  getCouponStats,
  isMissingCouponTable,
  listCoupons,
  normalizeCode,
  updateCoupon,
  type Coupon,
  type CouponStats,
} from '../../services/couponsService';

const MAX_PERCENT = 90;
const clampPct = (n: number) => Math.min(MAX_PERCENT, Math.max(1, Math.round(n)));
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const isExpired = (c: Coupon) => !!c.expires_on && c.expires_on < today();

/** Regulador de porcentagem: botões − / +, barra deslizante e campo numérico. */
function PercentControl({
  value,
  onChange,
  disabled,
  compact = false,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2 ${compact ? '' : 'w-full'}`}>
      <button type="button" className="btn-secondary h-9 w-9 shrink-0 p-0" disabled={disabled || value <= 1} onClick={() => onChange(clampPct(value - 1))} aria-label="Diminuir 1%">
        <Minus className="h-4 w-4" />
      </button>
      <input
        type="range"
        min={1}
        max={50}
        step={1}
        value={Math.min(value, 50)}
        disabled={disabled}
        onChange={(e) => onChange(clampPct(Number(e.target.value)))}
        className={`accent-brand-500 ${compact ? 'w-24 sm:w-32' : 'min-w-0 flex-1'}`}
        aria-label="Porcentagem de desconto"
      />
      <button type="button" className="btn-secondary h-9 w-9 shrink-0 p-0" disabled={disabled || value >= MAX_PERCENT} onClick={() => onChange(clampPct(value + 1))} aria-label="Aumentar 1%">
        <Plus className="h-4 w-4" />
      </button>
      <div className="relative w-[4.5rem] shrink-0">
        <input
          className="input h-9 py-1 pr-6 text-right font-semibold"
          inputMode="numeric"
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, ''));
            if (n) onChange(clampPct(n));
          }}
          aria-label="Desconto em %"
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-soft">%</span>
      </div>
    </div>
  );
}

function NewCouponForm({ onCreated }: { onCreated: () => void }) {
  const [code, setCode] = useState('');
  const [percent, setPercent] = useState(10);
  const [partner, setPartner] = useState('');
  const [expires, setExpires] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.length < 3) return setError('O código precisa ter pelo menos 3 letras ou números.');
    setSaving(true);
    try {
      await createCoupon({ code, percent, partner: partner.trim() || null, active: true, expires_on: expires || null });
      setCode('');
      setPartner('');
      setExpires('');
      setPercent(10);
      onCreated();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mb-6 space-y-4" noValidate>
      <h2 className="flex items-center gap-2 font-semibold">
        <TicketPercent className="h-5 w-5 text-brand-600" /> Novo cupom
      </h2>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className="label" htmlFor="cp-code">Código do cupom</label>
          <input
            id="cp-code"
            className="input font-semibold uppercase tracking-wide placeholder:font-normal placeholder:normal-case placeholder:tracking-normal"
            placeholder="Ex.: JOAO10"
            value={code}
            maxLength={30}
            onChange={(e) => setCode(normalizeCode(e.target.value))}
          />
          <p className="mt-1 text-xs text-ink-faint">Letras e números, sem espaço.</p>
        </div>
        <div>
          <label className="label" htmlFor="cp-partner">Influenciador / parceiro <span className="font-normal text-ink-faint">(opcional)</span></label>
          <input id="cp-partner" className="input" placeholder="Ex.: @joao.silva" value={partner} maxLength={80} onChange={(e) => setPartner(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="cp-exp">Válido até <span className="font-normal text-ink-faint">(opcional)</span></label>
          <input id="cp-exp" type="date" className="input" min={today()} value={expires} onChange={(e) => setExpires(e.target.value)} />
        </div>
      </div>
      <div>
        <p className="label">Desconto</p>
        <div className="max-w-md">
          <PercentControl value={percent} onChange={setPercent} disabled={saving} />
        </div>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Spinner />} Criar cupom
        </button>
      </div>
    </form>
  );
}

function CouponRow({
  coupon,
  stats,
  onChanged,
  variant = 'row',
}: {
  coupon: Coupon;
  stats?: CouponStats;
  onChanged: () => void;
  variant?: 'row' | 'card';
}) {
  const [percent, setPercent] = useState(coupon.percent);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const expired = isExpired(coupon);

  const run = async (what: string, fn: () => Promise<void>) => {
    setError(null);
    setBusy(what);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(couponShareLink(coupon.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copie o link do cupom:', couponShareLink(coupon.code));
    }
  };

  const status = !coupon.active ? (
    <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-ink-soft ring-1 ring-inset ring-line">Pausado</span>
  ) : expired ? (
    <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200">Expirado</span>
  ) : (
    <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-200">Ativo</span>
  );

  const askDelete = () => {
    const msg = stats?.orders
      ? `Excluir o cupom ${coupon.code}? Os ${stats.orders} pedido(s) feitos com ele continuam registrados. Se quiser só parar de aceitar, desligue o cupom.`
      : `Excluir o cupom ${coupon.code}?`;
    if (confirm(msg)) void run('del', () => deleteCoupon(coupon.id));
  };

  const toggle = (
    <label className="relative inline-flex cursor-pointer items-center gap-2 py-1">
      <input
        type="checkbox"
        className="peer sr-only"
        checked={coupon.active}
        disabled={busy !== null}
        onChange={() => run('active', () => updateCoupon(coupon.id, { active: !coupon.active }))}
        aria-label={coupon.active ? `Pausar o cupom ${coupon.code}` : `Ativar o cupom ${coupon.code}`}
      />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-line-strong transition after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:bg-green-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400" />
      {busy === 'active' ? <Spinner /> : status}
    </label>
  );

  const savePct = percent !== coupon.percent && (
    <button
      type="button"
      className="btn h-9 shrink-0 bg-green-600 px-2.5 text-white hover:bg-green-700"
      title="Salvar porcentagem"
      disabled={busy !== null}
      onClick={() => run('pct', () => updateCoupon(coupon.id, { percent }))}
    >
      {busy === 'pct' ? <Spinner /> : <Check className="h-4 w-4" />}
      {variant === 'card' && 'Salvar'}
    </button>
  );

  if (variant === 'card') {
    return (
      <article className={`card space-y-4 ${!coupon.active || expired ? 'bg-muted/40' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-all font-mono text-lg font-bold tracking-wide">{coupon.code}</p>
            {coupon.partner && <p className="text-sm text-ink-soft">{coupon.partner}</p>}
            <p className="text-xs text-ink-faint">
              {coupon.expires_on ? `Válido até ${formatDate(coupon.expires_on + 'T12:00:00')}` : 'Sem validade'}
            </p>
          </div>
          {toggle}
        </div>
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Desconto</p>
          <PercentControl value={percent} onChange={setPercent} disabled={busy !== null} />
          {savePct && <div className="mt-2 flex items-center justify-between gap-2"><p className="text-xs text-brand-700">Vale para os próximos pedidos.</p>{savePct}</div>}
          {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
        </div>
        <dl className="grid grid-cols-2 gap-2 rounded-xl bg-muted px-3 py-2.5 text-center">
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-ink-soft">Pedidos</dt>
            <dd className="font-semibold">{stats?.orders ?? 0}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-ink-soft">Vendas</dt>
            <dd className="font-semibold">{formatCurrency(stats?.revenue ?? 0)}</dd>
          </div>
        </dl>
        <div className="grid grid-cols-[1fr_auto] gap-2 border-t border-line pt-3">
          <button type="button" className="btn-secondary" onClick={copyLink}>
            {copied ? <Check className="h-4 w-4 text-green-600" /> : <Link2 className="h-4 w-4" />}
            {copied ? 'Link copiado!' : 'Copiar link do influenciador'}
          </button>
          <button type="button" className="btn-secondary px-3 text-red-600" title="Excluir cupom" aria-label={`Excluir o cupom ${coupon.code}`} disabled={busy !== null} onClick={askDelete}>
            {busy === 'del' ? <Spinner /> : <Trash2 className="h-4 w-4" />}
          </button>
        </div>
      </article>
    );
  }

  return (
    <tr className={`border-b border-line/60 align-top last:border-0 ${!coupon.active || expired ? 'bg-muted/40' : ''}`}>
      <td className="td">
        <p className="font-mono text-base font-bold tracking-wide">{coupon.code}</p>
        {coupon.partner && <p className="text-xs text-ink-soft">{coupon.partner}</p>}
        <p className="text-xs text-ink-faint">
          {coupon.expires_on ? `Válido até ${formatDate(coupon.expires_on + 'T12:00:00')}` : 'Sem validade'}
        </p>
      </td>
      <td className="td">
        <div className="flex items-center gap-2">
          <PercentControl value={percent} onChange={setPercent} disabled={busy !== null} compact />
          {percent !== coupon.percent && (
            <button
              type="button"
              className="btn bg-green-600 h-9 px-2.5 text-white hover:bg-green-700"
              title="Salvar porcentagem"
              disabled={busy !== null}
              onClick={() => run('pct', () => updateCoupon(coupon.id, { percent }))}
            >
              {busy === 'pct' ? <Spinner /> : <Check className="h-4 w-4" />}
            </button>
          )}
        </div>
        {percent !== coupon.percent && <p className="mt-1 text-[11px] text-brand-700">Clique no ✓ para salvar. Vale para os próximos pedidos.</p>}
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </td>
      <td className="td">{toggle}</td>
      <td className="td text-right">{stats?.orders ?? 0}</td>
      <td className="td text-right">
        <p className="font-medium">{formatCurrency(stats?.revenue ?? 0)}</p>
        {(stats?.discount ?? 0) > 0 && <p className="text-xs text-ink-soft">−{formatCurrency(stats!.discount)} em descontos</p>}
      </td>
      <td className="td">
        <div className="flex justify-end gap-1">
          <button type="button" className="btn-ghost px-2 py-1.5 text-xs" onClick={copyLink} title="Copiar link para o influenciador">
            {copied ? <Check className="h-4 w-4 text-green-600" /> : <Link2 className="h-4 w-4" />}
            <span className="hidden lg:inline">{copied ? 'Copiado!' : 'Link'}</span>
          </button>
          <button
            type="button"
            className="btn-ghost px-2 py-1.5 text-red-600 hover:bg-red-50"
            title="Excluir cupom"
            disabled={busy !== null}
            onClick={askDelete}
          >
            {busy === 'del' ? <Spinner /> : <Trash2 className="h-4 w-4" />}
          </button>
        </div>
      </td>
    </tr>
  );
}

type Filter = 'ativos' | 'todos';

export default function AdminCoupons() {
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [stats, setStats] = useState<Record<string, CouponStats>>({});
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('ativos');

  const reload = async () => {
    setLoading(true);
    try {
      const [list, st] = await Promise.all([listCoupons(), getCouponStats().catch(() => ({}))]);
      setCoupons(list);
      setStats(st);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => void reload(), []);

  const activeList = useMemo(() => (coupons ?? []).filter((c) => c.active && !isExpired(c)), [coupons]);
  const shown = filter === 'ativos' ? activeList : coupons ?? [];
  const totals = useMemo(
    () =>
      Object.values(stats).reduce(
        (acc, s) => ({ orders: acc.orders + s.orders, revenue: acc.revenue + s.revenue }),
        { orders: 0, revenue: 0 },
      ),
    [stats],
  );
  const missing = !!error && isMissingCouponTable(error);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Cupons" subtitle="Cupons de desconto para parcerias com influenciadores." />

      {missing ? (
        <Alert variant="warning">
          Para usar cupons, rode o arquivo <code>supabase/008_cupons.sql</code> no SQL Editor do Supabase e recarregue esta página.
        </Alert>
      ) : (
        <>
          <NewCouponForm onCreated={reload} />

          {coupons && coupons.length > 0 && (
            <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
              <div className="card px-3 py-3 sm:px-5 sm:py-4">
                <p className="text-[10px] uppercase leading-tight tracking-wide text-ink-soft sm:text-xs">Cupons ativos</p>
                <p className="mt-1 text-base font-semibold sm:text-2xl">{activeList.length}</p>
              </div>
              <div className="card px-3 py-3 sm:px-5 sm:py-4">
                <p className="text-[10px] uppercase leading-tight tracking-wide text-ink-soft sm:text-xs">Pedidos com cupom</p>
                <p className="mt-1 text-base font-semibold sm:text-2xl">{totals.orders}</p>
              </div>
              <div className="card px-3 py-3 sm:px-5 sm:py-4">
                <p className="text-[10px] uppercase leading-tight tracking-wide text-ink-soft sm:text-xs">Vendas com cupom</p>
                <p className="mt-1 text-base font-semibold sm:text-2xl">{formatCurrency(totals.revenue)}</p>
              </div>
            </div>
          )}

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 rounded-xl bg-muted p-1">
              {(
                [
                  ['ativos', `Ativos (${activeList.length})`],
                  ['todos', `Todos (${coupons?.length ?? 0})`],
                ] as [Filter, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${filter === id ? 'bg-white text-ink shadow-card' : 'text-ink-soft hover:text-ink'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="flex items-start gap-1.5 text-xs text-ink-soft sm:items-center">
              <Copy className="mt-0.5 h-3.5 w-3.5 shrink-0 sm:mt-0" />
              <span>O link do cupom já aplica o desconto sozinho. Mande para o influenciador.</span>
            </p>
          </div>

          {loading && !coupons ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={getErrorMessage(error)} onRetry={reload} />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={<TicketPercent className="h-6 w-6" />}
              title={filter === 'ativos' && coupons?.length ? 'Nenhum cupom ativo no momento' : 'Nenhum cupom criado ainda'}
              description={filter === 'ativos' && coupons?.length ? 'Veja a aba "Todos" para reativar um cupom.' : 'Crie o primeiro cupom no formulário acima.'}
            />
          ) : (
            <>
            {/* Celular: um cartão por cupom */}
            <div className="space-y-3 md:hidden">
              {shown.map((c) => (
                <CouponRow key={`m-${c.id}-${c.percent}-${c.active}`} coupon={c} stats={stats[c.code]} onChanged={reload} variant="card" />
              ))}
            </div>

            {/* Computador: tabela */}
            <div className="card hidden overflow-x-auto p-0 md:block">
              <table className="w-full min-w-[920px]">
                <thead className="border-b border-line bg-muted">
                  <tr>
                    <th className="th">Cupom</th>
                    <th className="th">Desconto</th>
                    <th className="th">Situação</th>
                    <th className="th text-right">Pedidos</th>
                    <th className="th text-right">Vendas</th>
                    <th className="th" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => (
                    <CouponRow key={`${c.id}-${c.percent}-${c.active}`} coupon={c} stats={stats[c.code]} onChanged={reload} />
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
          <p className="mt-3 text-xs text-ink-faint">
            Pedidos e vendas não contam pedidos cancelados. Cupons não valem para revendedores (já têm preço especial).
          </p>
        </>
      )}
    </div>
  );
}
