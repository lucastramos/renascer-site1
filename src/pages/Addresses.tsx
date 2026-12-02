import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Home, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { Alert, EmptyState, ErrorState, LoadingState, Spinner } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { getErrorMessage } from '../lib/errors';
import {
  UFS,
  createAddress,
  deleteAddress,
  formatCep,
  isMissingAddressTable,
  listAddresses,
  lookupCep,
  ufName,
  updateAddress,
  type Address,
  type AddressInput,
} from '../services/addressesService';

type Tab = 'lista' | 'novo';

const EMPTY: AddressInput = {
  label: '',
  cep: '',
  street: '',
  number: '',
  district: '',
  city: '',
  state: '',
  complement: '',
  is_default: false,
};

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <p className="min-w-0">
      <span className="text-ink-faint">{label}: </span>
      <span className="break-words text-ink">{value}</span>
    </p>
  );
}

function AddressCard({
  address,
  onEdit,
  onChanged,
}: {
  address: Address;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<'del' | 'def' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (what: 'del' | 'def', fn: () => Promise<void>) => {
    setError(null);
    setBusy(what);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(getErrorMessage(e));
      setBusy(null);
    }
  };

  return (
    <article className={`card space-y-3 ${address.is_default ? 'border-brand-400 ring-1 ring-brand-400/50' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold">
          <Home className="h-4 w-4 text-brand-600" /> {address.label || 'Endereço'}
        </p>
        {address.is_default ? (
          <span className="rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-bold uppercase text-black">Principal</span>
        ) : (
          <button
            type="button"
            className="inline-flex items-center gap-1 py-1 text-xs font-medium text-brand-700 hover:underline"
            disabled={busy !== null}
            onClick={() => run('def', () => updateAddress(address.id, { is_default: true }))}
          >
            {busy === 'def' ? <Spinner /> : <Star className="h-3.5 w-3.5" />} Tornar principal
          </button>
        )}
      </div>

      <div className="space-y-1 text-sm">
        <Field label="Logradouro" value={address.street} />
        <Field label="Número" value={address.number} />
        <Field label="CEP" value={formatCep(address.cep)} />
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          <Field label="Bairro" value={address.district} />
          <Field label="Cidade" value={address.city} />
        </div>
        <Field label="Estado" value={`${ufName(address.state)} (${address.state})`} />
        <Field label="Complemento" value={address.complement} />
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end">
        <button
          type="button"
          className="btn-danger"
          disabled={busy !== null}
          onClick={() => {
            if (confirm('Remover este endereço?')) void run('del', () => deleteAddress(address.id));
          }}
        >
          {busy === 'del' ? <Spinner /> : <Trash2 className="h-4 w-4" />} Remover
        </button>
        <button type="button" className="btn-primary" disabled={busy !== null} onClick={onEdit}>
          <Pencil className="h-4 w-4" /> Atualizar
        </button>
      </div>
    </article>
  );
}

function AddressForm({
  userId,
  editing,
  isFirst,
  onSaved,
  onCancel,
}: {
  userId: string;
  editing: Address | null;
  isFirst: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState<AddressInput>(() =>
    editing
      ? {
          label: editing.label ?? '',
          cep: formatCep(editing.cep),
          street: editing.street,
          number: editing.number,
          district: editing.district,
          city: editing.city,
          state: editing.state,
          complement: editing.complement ?? '',
          is_default: editing.is_default,
        }
      : { ...EMPTY, is_default: isFirst },
  );
  const [cepState, setCepState] = useState<'idle' | 'loading' | 'notfound'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const numberRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof AddressInput, v: string | boolean) => setF((cur) => ({ ...cur, [k]: v }));

  const onCep = async (raw: string) => {
    const formatted = formatCep(raw);
    set('cep', formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length !== 8) return setCepState('idle');
    setCepState('loading');
    const found = await lookupCep(digits);
    if (!found) return setCepState('notfound');
    setCepState('idle');
    setF((cur) => ({
      ...cur,
      street: found.street || cur.street,
      district: found.district || cur.district,
      city: found.city || cur.city,
      state: found.state || cur.state,
    }));
    setTimeout(() => numberRef.current?.focus(), 50);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cep = String(f.cep).replace(/\D/g, '');
    if (cep.length !== 8) return setError('Informe um CEP com 8 números.');
    if (f.street.trim().length < 2) return setError('Informe o logradouro (rua, avenida...).');
    if (!f.number.trim()) return setError('Informe o número (ou "S/N").');
    if (f.district.trim().length < 2) return setError('Informe o bairro.');
    if (f.city.trim().length < 2) return setError('Informe a cidade.');
    if (!f.state) return setError('Escolha o estado.');
    const input: AddressInput = {
      label: f.label?.trim() || null,
      cep,
      street: f.street.trim(),
      number: f.number.trim(),
      district: f.district.trim(),
      city: f.city.trim(),
      state: f.state,
      complement: f.complement?.trim() || null,
      is_default: f.is_default,
    };
    setSaving(true);
    try {
      if (editing) await updateAddress(editing.id, input);
      else await createAddress(userId, input);
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4" noValidate>
      <h2 className="font-semibold">{editing ? 'Atualizar endereço' : 'Novo endereço'}</h2>

      <div className="grid grid-cols-[1fr_auto] items-end gap-3">
        <div>
          <label className="label" htmlFor="cep">CEP</label>
          <input
            id="cep"
            className="input"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            value={f.cep}
            onChange={(e) => void onCep(e.target.value)}
          />
        </div>
        <a
          href="https://buscacepinter.correios.com.br/app/endereco/index.php"
          target="_blank"
          rel="noreferrer"
          className="pb-3 text-xs font-medium text-brand-700 hover:underline"
        >
          Não sei o CEP
        </a>
      </div>
      {cepState === 'loading' && (
        <p className="-mt-2 flex items-center gap-2 text-xs text-ink-soft"><Spinner /> Buscando endereço…</p>
      )}
      {cepState === 'notfound' && <p className="-mt-2 text-xs text-ink-soft">CEP não encontrado. Preencha os campos abaixo.</p>}

      <div>
        <label className="label" htmlFor="street">Logradouro</label>
        <input id="street" className="input" autoComplete="address-line1" placeholder="Rua, avenida…" value={f.street} maxLength={150} onChange={(e) => set('street', e.target.value)} />
      </div>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <div>
          <label className="label" htmlFor="number">Número</label>
          <input id="number" ref={numberRef} className="input" inputMode="numeric" placeholder="Ex.: 720" value={f.number} maxLength={20} onChange={(e) => set('number', e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="complement">Complemento <span className="font-normal text-ink-faint">(opcional)</span></label>
          <input id="complement" className="input" autoComplete="address-line2" placeholder="Apto, bloco, referência" value={f.complement ?? ''} maxLength={120} onChange={(e) => set('complement', e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="district">Bairro</label>
        <input id="district" className="input" value={f.district} maxLength={80} onChange={(e) => set('district', e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="city">Cidade</label>
          <input id="city" className="input" autoComplete="address-level2" value={f.city} maxLength={80} onChange={(e) => set('city', e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="state">Estado</label>
          <select id="state" className="input" value={f.state} onChange={(e) => set('state', e.target.value)}>
            <option value="">UF</option>
            {UFS.map(([uf, name]) => (
              <option key={uf} value={uf}>{uf} — {name}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="label">Nome do endereço <span className="font-normal text-ink-faint">(opcional)</span></label>
        <input id="label" className="input" placeholder="Ex.: Casa, Loja, Trabalho" value={f.label ?? ''} maxLength={40} onChange={(e) => set('label', e.target.value)} />
      </div>
      {!(editing?.is_default) && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-brand-500" checked={f.is_default} onChange={(e) => set('is_default', e.target.checked)} />
          Usar como endereço principal
        </label>
      )}

      {error && <Alert variant="error">{error}</Alert>}

      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Spinner />} {editing ? 'Salvar' : 'Salvar endereço'}
        </button>
      </div>
    </form>
  );
}

export default function Addresses() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const backTo = params.get('voltar') === 'checkout' ? '/checkout' : null;

  const [items, setItems] = useState<Address[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>(params.get('novo') ? 'novo' : 'lista');
  const [editing, setEditing] = useState<Address | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const reload = async () => {
    if (!userId) return;
    setLoading(true);
    try {
      setItems(await listAddresses(userId));
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => void reload(), [userId]);

  const goTab = (t: Tab) => {
    setTab(t);
    if (t === 'lista') setEditing(null);
    setSaved(null);
    if (params.get('novo')) {
      params.delete('novo');
      setParams(params, { replace: true });
    }
  };

  const missing = !!error && isMissingAddressTable(error);

  return (
    <div className="container-page max-w-2xl py-6 sm:py-10">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          className="btn-ghost -ml-2 px-2"
          aria-label="Voltar"
          onClick={() => (backTo ? navigate(backTo) : window.history.length > 1 ? navigate(-1) : navigate('/meus-pedidos'))}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-xl font-bold sm:text-2xl">Endereços para entrega</h1>
      </div>

      {missing ? (
        <Alert variant="warning">
          Os endereços ainda não estão disponíveis. (Proprietário: rode o arquivo <code>supabase/010_enderecos.sql</code> no SQL
          Editor do Supabase.)
        </Alert>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 border-b border-line" role="tablist">
            {(
              [
                ['lista', `Endereços${items ? ` (${items.length})` : ''}`],
                ['novo', editing ? 'Atualizar' : 'Novo'],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => goTab(id)}
                className={`-mb-px border-b-2 py-3 text-sm font-semibold transition ${
                  tab === id ? 'border-brand-500 text-ink' : 'border-transparent text-ink-faint hover:text-ink-soft'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {saved && tab === 'lista' && (
            <div className="mb-4">
              <Alert variant="success">
                {saved}
                {backTo && (
                  <>
                    {' '}
                    <Link to={backTo} className="font-semibold underline">Voltar para o pedido</Link>
                  </>
                )}
              </Alert>
            </div>
          )}

          {tab === 'novo' ? (
            <AddressForm
              key={editing?.id ?? 'novo'}
              userId={userId}
              editing={editing}
              isFirst={!items?.length}
              onCancel={() => goTab('lista')}
              onSaved={() => {
                const msg = editing ? 'Endereço atualizado.' : 'Endereço salvo.';
                setEditing(null);
                setTab('lista');
                setSaved(msg);
                void reload();
                if (backTo && !editing) navigate(backTo);
              }}
            />
          ) : loading && !items ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={getErrorMessage(error)} onRetry={reload} />
          ) : !items?.length ? (
            <EmptyState
              icon={<MapPin className="h-6 w-6" />}
              title="Nenhum endereço salvo"
              description="Salve seus endereços para escolher com um toque na hora do pedido."
              action={
                <button type="button" className="btn-primary" onClick={() => goTab('novo')}>
                  <Plus className="h-4 w-4" /> Cadastrar endereço
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {items.map((a) => (
                <AddressCard
                  key={`${a.id}-${a.is_default}`}
                  address={a}
                  onChanged={reload}
                  onEdit={() => {
                    setEditing(a);
                    setTab('novo');
                    setSaved(null);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              ))}
              {items.length < 10 && (
                <button type="button" className="btn-secondary w-full" onClick={() => goTab('novo')}>
                  <Plus className="h-4 w-4" /> Novo endereço
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
