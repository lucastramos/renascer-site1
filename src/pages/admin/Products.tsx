import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Power, X } from 'lucide-react';
import { Alert, EmptyState, ErrorState, LoadingState, PageHeader, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { CATEGORY_LABEL } from '../../lib/categories';
import { getErrorMessage } from '../../lib/errors';
import { formatCurrency, parseDecimal } from '../../lib/format';
import { createProduct, listProducts, updateProduct, type ProductInput } from '../../services/productsService';
import type { Category, PricingType, Product } from '../../types';

interface FormState {
  name: string;
  category: Category;
  description: string;
  pricing_type: PricingType;
  price: string;
  active: boolean;
}

const EMPTY: FormState = { name: '', category: 'banner', description: '', pricing_type: 'm2', price: '', active: true };

const toForm = (p: Product): FormState => ({
  name: p.name,
  category: p.category,
  description: p.description ?? '',
  pricing_type: p.pricing_type,
  price: p.price_per_m2 != null ? String(p.price_per_m2).replace('.', ',') : '',
  active: p.active,
});

function ProductForm({ initial, onCancel, onSubmit }: {
  initial: FormState;
  onCancel: () => void;
  onSubmit: (input: ProductInput) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) return setError('Informe o nome do produto.');
    let price: number | null = null;
    if (form.pricing_type === 'm2') {
      price = parseDecimal(form.price);
      if (!Number.isFinite(price) || price <= 0) return setError('Informe um preço por m² válido.');
      price = Math.round(price * 100) / 100;
    }
    setSaving(true);
    try {
      await onSubmit({
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim() || null,
        pricing_type: form.pricing_type,
        price_per_m2: price,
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
      <div>
        <label className="label" htmlFor="pricing">Tipo de preço</label>
        <select id="pricing" className="input" value={form.pricing_type} onChange={(e) => setForm({ ...form, pricing_type: e.target.value as PricingType })}>
          <option value="m2">Por m² (cálculo automático)</option>
          <option value="orcamento">Sob orçamento</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="price">Preço por m² (R$)</label>
        <input
          id="price"
          className="input"
          inputMode="decimal"
          placeholder="Ex.: 60,00"
          disabled={form.pricing_type !== 'm2'}
          value={form.pricing_type === 'm2' ? form.price : ''}
          onChange={(e) => setForm({ ...form, price: e.target.value })}
        />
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

export default function AdminProducts() {
  const { data, loading, error, reload } = useAsync(() => listProducts({ includeInactive: true }), []);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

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
        subtitle="Alterações de preço valem para novos pedidos; pedidos já feitos mantêm o valor da época."
        action={
          editing === null && (
            <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> Novo produto
            </button>
          )
        }
      />

      {editing !== null && (
        <ProductForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? EMPTY : toForm(editing)}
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

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Nenhum produto cadastrado" description="Cadastre o primeiro produto para começar a receber pedidos." />
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-gray-100 bg-gray-50">
              <tr>
                <th className="th">Produto</th>
                <th className="th">Categoria</th>
                <th className="th">Preço</th>
                <th className="th">Situação</th>
                <th className="th text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className="border-b border-gray-50 last:border-0">
                  <td className="td">
                    <p className="font-medium">{p.name}</p>
                    {p.description && <p className="max-w-xs truncate text-xs text-ink-soft">{p.description}</p>}
                  </td>
                  <td className="td">{CATEGORY_LABEL[p.category]}</td>
                  <td className="td whitespace-nowrap">
                    {p.pricing_type === 'm2' && p.price_per_m2 != null ? `${formatCurrency(p.price_per_m2)}/m²` : 'Sob orçamento'}
                  </td>
                  <td className="td">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${p.active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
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
      )}
    </div>
  );
}
