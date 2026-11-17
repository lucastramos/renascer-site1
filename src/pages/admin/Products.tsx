import { useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Power, Store, User, X } from 'lucide-react';
import { Alert, EmptyState, ErrorState, LoadingState, PageHeader, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { CATEGORY_LABEL } from '../../lib/categories';
import { getErrorMessage } from '../../lib/errors';
import { parseDecimal } from '../../lib/format';
import { createProduct, listProducts, updateProduct, type ProductInput } from '../../services/productsService';
import type { Category, PricingType, Product } from '../../types';

/** "60" → "60,00"; vazio para null. */
const toField = (v: number | null | undefined) => (v != null ? Number(v).toFixed(2).replace('.', ',') : '');

/** Lê um preço digitado. `undefined` = inválido; `null` = vazio. */
function readPrice(text: string, required: boolean): number | null | undefined {
  if (text.trim() === '') return required ? undefined : null;
  const v = parseDecimal(text);
  if (!Number.isFinite(v) || v < 0 || (required && v === 0)) return undefined;
  return Math.round(v * 100) / 100;
}

interface FormState {
  name: string;
  category: Category;
  description: string;
  pricing_type: PricingType;
  price: string;
  resellerPrice: string;
  active: boolean;
}

const EMPTY: FormState = { name: '', category: 'banner', description: '', pricing_type: 'm2', price: '', resellerPrice: '', active: true };

const toForm = (p: Product): FormState => ({
  name: p.name,
  category: p.category,
  description: p.description ?? '',
  pricing_type: p.pricing_type,
  price: toField(p.price_per_m2),
  resellerPrice: toField(p.reseller_price_per_m2),
  active: p.active,
});

function ProductForm({ initial, supportsReseller, onCancel, onSubmit }: {
  initial: FormState;
  supportsReseller: boolean;
  onCancel: () => void;
  onSubmit: (input: ProductInput) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const byArea = form.pricing_type === 'm2';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) return setError('Informe o nome do produto.');
    let price: number | null = null;
    let resellerPrice: number | null = null;
    if (byArea) {
      const p = readPrice(form.price, true);
      if (p === undefined) return setError('Informe um preço comum por m² válido.');
      price = p;
      const r = readPrice(form.resellerPrice, false);
      if (r === undefined) return setError('Preço de revendedor inválido.');
      resellerPrice = r;
    }
    setSaving(true);
    try {
      await onSubmit({
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim() || null,
        pricing_type: form.pricing_type,
        price_per_m2: price,
        ...(supportsReseller ? { reseller_price_per_m2: resellerPrice } : {}),
        active: form.active,
      });
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="card mb-6 grid gap-4 sm:grid-cols-2" noValidate>
      <div>
        <label className="label" htmlFor="name">Nome</label>
        <input id="name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor="category">Categoria</label>
        <select id="category" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Category })}>
          {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
            <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="pricing">Tipo de preço</label>
        <select id="pricing" className="input" value={form.pricing_type} onChange={(e) => setForm({ ...form, pricing_type: e.target.value as PricingType })}>
          <option value="m2">Por m² (cálculo automático)</option>
          <option value="orcamento">Sob orçamento</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="price">Preço cliente comum (R$/m²)</label>
        <input id="price" className="input" inputMode="decimal" placeholder="Ex.: 60,00" disabled={!byArea}
          value={byArea ? form.price : ''} onChange={(e) => setForm({ ...form, price: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor="rprice">Preço revendedor (R$/m²) <span className="font-normal text-ink-soft">— opcional</span></label>
        <input id="rprice" className="input" inputMode="decimal" placeholder="Ex.: 45,00" disabled={!byArea || !supportsReseller}
          value={byArea ? form.resellerPrice : ''} onChange={(e) => setForm({ ...form, resellerPrice: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="description">Descrição (opcional)</label>
        <textarea id="description" className="input min-h-[70px]" value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
        Disponível para os clientes
      </label>
      {error && <div className="sm:col-span-2"><Alert variant="error">{error}</Alert></div>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="btn-primary" disabled={saving}>{saving && <Spinner />} Salvar</button>
        <button type="button" className="btn-secondary" onClick={onCancel}><X className="h-4 w-4" /> Cancelar</button>
      </div>
    </form>
  );
}

/** Edição rápida dos dois preços por m² direto na tabela. */
function PriceEditor({ product, supportsReseller, onSaved }: { product: Product; supportsReseller: boolean; onSaved: () => void }) {
  const [common, setCommon] = useState(toField(product.price_per_m2));
  const [reseller, setReseller] = useState(toField(product.reseller_price_per_m2));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const changed = common !== toField(product.price_per_m2) || reseller !== toField(product.reseller_price_per_m2);

  const save = async () => {
    setError(null);
    const c = readPrice(common, true);
    if (c === undefined) return setError('Preço comum inválido.');
    const r = readPrice(reseller, false);
    if (r === undefined) return setError('Preço de revendedor inválido.');
    setSaving(true);
    try {
      await updateProduct(product.id, { price_per_m2: c, ...(supportsReseller ? { reseller_price_per_m2: r } : {}) });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      onSaved();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const field = (id: string, value: string, set: (v: string) => void, icon: typeof User, label: string, placeholder: string, disabled = false) => {
    const Icon = icon;
    return (
      <label className="block min-w-0" htmlFor={id}>
        <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">
          <Icon className="h-3 w-3" /> {label}
        </span>
        <span className="relative block">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-soft">R$</span>
          <input
            id={id}
            className="input w-full py-2 pl-8 pr-2 sm:w-32"
            inputMode="decimal"
            placeholder={placeholder}
            value={value}
            disabled={disabled}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && changed && void save()}
          />
        </span>
      </label>
    );
  };

  return (
    <div>
      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:flex sm:flex-wrap">
        {field(`c-${product.id}`, common, setCommon, User, 'Comum /m²', '60,00')}
        {field(`r-${product.id}`, reseller, setReseller, Store, 'Revendedor /m²', supportsReseller ? 'opcional' : '—', !supportsReseller)}
        <button
          type="button"
          className={`btn h-[42px] px-3 py-2 ${changed ? 'bg-green-600 text-white hover:bg-green-700' : 'border border-line text-ink-faint'}`}
          disabled={!changed || saving}
          onClick={save}
          title="Salvar preços"
        >
          {saving ? <Spinner /> : <Check className="h-4 w-4" />}
          <span className="sr-only">Salvar</span>
        </button>
      </div>
      {saved && <p className="mt-1 text-xs font-medium text-green-700">Preços salvos.</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {supportsReseller && !reseller.trim() && (
        <p className="mt-1 text-[11px] text-ink-faint">Sem preço de revendedor: o revendedor paga o comum menos o desconto do cadastro dele.</p>
      )}
    </div>
  );
}

export default function AdminProducts() {
  const { data, loading, error, reload } = useAsync(() => listProducts({ includeInactive: true }), []);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  // A coluna de preço de revendedor existe depois de rodar supabase/004_preco_lojista.sql
  const supportsReseller = !!data?.length && data.some((p) => 'reseller_price_per_m2' in p);

  const toggleActive = async (p: Product) => {
    setToggleError(null);
    try {
      await updateProduct(p.id, { active: !p.active });
      reload();
    } catch (e) {
      setToggleError(getErrorMessage(e));
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Produtos e preços"
        subtitle="Preço por m² para cliente comum e para revendedor. Alterações valem para novos pedidos; pedidos já feitos mantêm o valor da época."
        action={
          editing === null && (
            <button type="button" className="btn-primary shrink-0 whitespace-nowrap" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> Novo produto
            </button>
          )
        }
      />

      {data && data.length > 0 && !supportsReseller && (
        <div className="mb-4">
          <Alert variant="warning">
            Para definir o preço de revendedor, rode o arquivo <code>supabase/004_preco_lojista.sql</code> no SQL Editor do Supabase.
          </Alert>
        </div>
      )}

      {editing !== null && (
        <ProductForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? EMPTY : toForm(editing)}
          supportsReseller={supportsReseller}
          onCancel={() => setEditing(null)}
          onSubmit={async (input) => {
            if (editing === 'new') await createProduct(input);
            else await updateProduct(editing.id, input);
            setEditing(null);
            reload();
          }}
        />
      )}

      {toggleError && <div className="mb-4"><Alert variant="error">{toggleError}</Alert></div>}

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Nenhum produto cadastrado" description="Cadastre o primeiro produto para começar a receber pedidos." />
      ) : (
        <>
        {/* Celular: um cartão por produto */}
        <div className="space-y-3 md:hidden">
          {data.map((p) => (
            <article key={p.id} className="card space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-xs text-ink-soft">{CATEGORY_LABEL[p.category]}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${p.active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-ink-soft'}`}>
                  {p.active ? 'Ativo' : 'Inativo'}
                </span>
              </div>
              {p.pricing_type === 'm2' ? (
                <PriceEditor
                  key={`m-${p.id}-${p.price_per_m2}-${p.reseller_price_per_m2}`}
                  product={p}
                  supportsReseller={supportsReseller}
                  onSaved={reload}
                />
              ) : (
                <p className="text-sm text-ink-soft">Sob orçamento</p>
              )}
              <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                <button type="button" className="btn-secondary" onClick={() => { setEditing(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                  <Pencil className="h-4 w-4" /> Editar
                </button>
                <button type="button" className="btn-secondary" onClick={() => toggleActive(p)}>
                  <Power className="h-4 w-4" /> {p.active ? 'Desativar' : 'Ativar'}
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Computador: tabela */}
        <div className="card hidden overflow-x-auto p-0 md:block">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line bg-muted">
              <tr>
                <th className="th">Produto</th>
                <th className="th">Preço por m²</th>
                <th className="th">Situação</th>
                <th className="th text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="td">
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-ink-soft">{CATEGORY_LABEL[p.category]}</p>
                    {p.description && <p className="max-w-xs truncate text-xs text-ink-faint">{p.description}</p>}
                  </td>
                  <td className="td">
                    {p.pricing_type === 'm2' ? (
                      <PriceEditor
                        key={`${p.id}-${p.price_per_m2}-${p.reseller_price_per_m2}`}
                        product={p}
                        supportsReseller={supportsReseller}
                        onSaved={reload}
                      />
                    ) : (
                      <span className="text-ink-soft">Sob orçamento</span>
                    )}
                  </td>
                  <td className="td">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${p.active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-ink-soft'}`}>
                      {p.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="td">
                    <div className="flex justify-end gap-1">
                      <button type="button" className="btn-ghost px-2.5 py-1.5" onClick={() => setEditing(p)}>
                        <Pencil className="h-4 w-4" /> Editar
                      </button>
                      <button type="button" className="btn-ghost px-2.5 py-1.5" onClick={() => toggleActive(p)}>
                        <Power className="h-4 w-4" /> {p.active ? 'Desativar' : 'Ativar'}
                      </button>
                    </div>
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
