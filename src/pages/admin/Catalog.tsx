import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Alert, EmptyState, ErrorState, LoadingState, PageHeader, Spinner } from '../../components/ui';
import { getErrorMessage } from '../../lib/errors';
import { formatCurrency, parseDecimal } from '../../lib/format';
import {
  MAX_CATALOG_PHOTOS,
  catalogPhotoUrl,
  createCatalogItem,
  deleteCatalogItem,
  isMissingCatalogTable,
  listCatalog,
  listQuantityTiers,
  removeCatalogPhotos,
  saveQuantityTiers,
  updateCatalogItem,
  uploadCatalogPhoto,
  validateCatalogPhoto,
  type CatalogItem,
  type QuantityTier,
} from '../../services/catalogService';

/** Foto na lista do formulário: já enviada (path) ou nova (file, ainda não enviada). */
type Photo = { key: string; path?: string; file?: File; preview: string };

/** Linha da tabela de preço por quantidade (texto como digitado). */
type TierRow = { key: string; qty: string; price: string };
const toRow = (t: QuantityTier): TierRow => ({
  key: crypto.randomUUID(),
  qty: String(t.min_qty),
  price: String(t.unit_price).replace('.', ','),
});

/** Faixas de preço por quantidade (valem para todos os clientes). */
function QuantityTiersEditor({
  rows,
  setRows,
  available,
  disabled,
}: {
  rows: TierRow[];
  setRows: (fn: (cur: TierRow[]) => TierRow[]) => void;
  available: boolean;
  disabled: boolean;
}) {
  const update = (key: string, field: 'qty' | 'price', value: string) =>
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  return (
    <div className="rounded-xl border border-line bg-muted/60 p-4">
      <div className="mb-1 flex items-center gap-2">
        <Layers className="h-4 w-4 text-brand-600" />
        <p className="text-sm font-semibold">Preço por quantidade</p>
        <span className="text-xs text-ink-faint">— opcional</span>
      </div>
      <p className="mb-3 text-xs text-ink-soft">
        Vale para todos os clientes: quem compra mais paga menos por unidade. Abaixo da primeira faixa vale o campo "Valor".
      </p>

      {!available ? (
        <Alert variant="warning">
          Para usar o preço por quantidade, rode o arquivo <code>supabase/013_preco_por_quantidade.sql</code> no SQL Editor do Supabase.
        </Alert>
      ) : (
        <>
          {rows.length > 0 && (
            <div className="mb-2 hidden grid-cols-[1fr_1fr_40px] gap-2 px-1 text-[11px] font-medium uppercase tracking-wide text-ink-faint sm:grid">
              <span>A partir de (unidades)</span>
              <span>Preço por unidade (R$)</span>
              <span />
            </div>
          )}
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.key} className="grid grid-cols-[1fr_1fr_40px] items-center gap-2">
                <div className="relative">
                  <input
                    className="input pr-10"
                    inputMode="numeric"
                    placeholder="Ex.: 10"
                    value={r.qty}
                    disabled={disabled}
                    aria-label="A partir de quantas unidades"
                    onChange={(e) => update(r.key, 'qty', e.target.value.replace(/\D/g, ''))}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-faint">un.</span>
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-faint">R$</span>
                  <input
                    className="input pl-9"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={r.price}
                    disabled={disabled}
                    aria-label="Preço por unidade"
                    onChange={(e) => update(r.key, 'price', e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn-ghost px-2 text-red-600 hover:bg-red-50"
                  title="Remover faixa"
                  disabled={disabled}
                  onClick={() => setRows((cur) => cur.filter((x) => x.key !== r.key))}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn-secondary mt-3 py-2 text-xs"
            disabled={disabled || rows.length >= 8}
            onClick={() => {
              const last = rows[rows.length - 1];
              const suggestion = last && Number(last.qty) > 0 ? String(Number(last.qty) * (rows.length === 1 ? 5 : 2)) : rows.length ? '' : '10';
              setRows((cur) => [...cur, { key: crypto.randomUUID(), qty: suggestion, price: '' }]);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Adicionar faixa de quantidade
          </button>
          {rows.length === 0 && (
            <p className="mt-2 text-xs text-ink-faint">Ex.: a partir de 10 un. → R$ 55,00 cada; a partir de 50 un. → R$ 45,00 cada.</p>
          )}
        </>
      )}
    </div>
  );
}

function CatalogForm({
  item,
  tiers,
  tiersAvailable,
  nextOrder,
  onClose,
  onSaved,
}: {
  item: CatalogItem | null;
  tiers: QuantityTier[];
  tiersAvailable: boolean;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [price, setPrice] = useState(item?.price_from != null ? String(item.price_from).replace('.', ',') : '');
  const [active, setActive] = useState(item?.active ?? true);
  const [photos, setPhotos] = useState<Photo[]>(
    () => item?.images.map((p) => ({ key: p, path: p, preview: catalogPhotoUrl(p) })) ?? [],
  );
  const [tierRows, setTierRows] = useState<TierRow[]>(() => tiers.map(toRow));
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  // Libera as prévias locais ao fechar
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => p.file && URL.revokeObjectURL(p.preview)), []);

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;
    setError(null);
    const room = MAX_CATALOG_PHOTOS - photos.length;
    const files = Array.from(list);
    const problems: string[] = [];
    const accepted: Photo[] = [];
    for (const f of files) {
      const err = validateCatalogPhoto(f);
      if (err) problems.push(err);
      else if (accepted.length < room)
        accepted.push({ key: crypto.randomUUID(), file: f, preview: URL.createObjectURL(f) });
    }
    if (files.length - problems.length > room) problems.push(`Máximo de ${MAX_CATALOG_PHOTOS} fotos por peça.`);
    if (problems.length) setError(problems.join(' '));
    setPhotos((cur) => [...cur, ...accepted]);
  };

  const move = (i: number, dir: -1 | 1) =>
    setPhotos((cur) => {
      const j = i + dir;
      if (j < 0 || j >= cur.length) return cur;
      const next = [...cur];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const makeCover = (i: number) => setPhotos((cur) => [cur[i], ...cur.filter((_, k) => k !== i)]);

  const remove = (i: number) =>
    setPhotos((cur) => {
      const p = cur[i];
      if (p.file) URL.revokeObjectURL(p.preview);
      return cur.filter((_, k) => k !== i);
    });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError('Informe o nome da peça.');
    if (!price.trim()) return setError('Informe o valor da peça.');
    const priceFrom = Math.round(parseDecimal(price) * 100) / 100;
    if (!Number.isFinite(priceFrom) || priceFrom <= 0) return setError('Valor inválido. Ex.: 35,00');
    if (photos.length === 0) return setError('Adicione pelo menos uma foto da peça.');

    // Faixas de quantidade: ignora linhas totalmente vazias
    const tiersToSave: QuantityTier[] = [];
    for (const r of tierRows) {
      if (!r.qty.trim() && !r.price.trim()) continue;
      const q = Number(r.qty);
      const v = parseDecimal(r.price);
      if (!Number.isInteger(q) || q < 2) return setError('Na tabela de preço por quantidade, informe a quantidade mínima (2 ou mais).');
      if (!Number.isFinite(v) || v < 0) return setError(`Na tabela de preço por quantidade, informe o preço para ${q} unidades.`);
      if (tiersToSave.some((t) => t.min_qty === q)) return setError(`A quantidade ${q} aparece duas vezes na tabela de preço por quantidade.`);
      tiersToSave.push({ min_qty: q, unit_price: Math.round(v * 100) / 100 });
    }
    tiersToSave.sort((a, b) => a.min_qty - b.min_qty);

    const uploaded: string[] = [];
    try {
      const paths: string[] = [];
      const pending = photos.filter((p) => p.file).length;
      let done = 0;
      for (const p of photos) {
        if (p.path) {
          paths.push(p.path);
          continue;
        }
        setProgress(`Enviando foto ${++done} de ${pending}...`);
        const path = await uploadCatalogPhoto(p.file!);
        uploaded.push(path);
        paths.push(path);
      }
      setProgress('Salvando...');
      const input = {
        name: name.trim(),
        description: description.trim() || null,
        price_from: priceFrom,
        images: paths,
        active,
      };
      let itemId: string;
      if (item) {
        await updateCatalogItem(item.id, input);
        itemId = item.id;
        const dropped = item.images.filter((p) => !paths.includes(p));
        if (dropped.length) await removeCatalogPhotos(dropped).catch(() => undefined);
      } else {
        itemId = await createCatalogItem({ ...input, sort_order: nextOrder });
      }
      if (tiersAvailable && JSON.stringify(tiersToSave) !== JSON.stringify(tiers)) {
        await saveQuantityTiers(itemId, tiersToSave);
      }
      onSaved();
    } catch (err) {
      if (uploaded.length) await removeCatalogPhotos(uploaded).catch(() => undefined);
      setError(getErrorMessage(err));
      setProgress(null);
    }
  };

  const busy = progress !== null;

  return (
    <form onSubmit={handleSubmit} className="card mb-6 space-y-5" noValidate>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{item ? 'Editar peça' : 'Nova peça no catálogo'}</h2>
        <button type="button" className="btn-ghost px-2" onClick={onClose} disabled={busy} aria-label="Fechar">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Fotos */}
      <div>
        <p className="label">
          Fotos da peça <span className="font-normal text-ink-faint">({photos.length}/{MAX_CATALOG_PHOTOS} — a primeira é a capa)</span>
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((p, i) => (
            <div key={p.key} className="group relative overflow-hidden rounded-xl border border-line bg-muted">
              <img src={p.preview} alt={`Foto ${i + 1}`} className="aspect-square w-full object-cover" />
              {i === 0 && (
                <span className="absolute left-2 top-2 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold uppercase text-black">Capa</span>
              )}
              {p.file && (
                <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-ink-soft">Nova</span>
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-gradient-to-t from-black/60 to-transparent p-2">
                <button type="button" className="rounded-lg bg-white/90 p-1.5 text-ink hover:bg-white disabled:opacity-40" onClick={() => move(i, -1)} disabled={busy || i === 0} title="Mover para a esquerda">
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                {i !== 0 && (
                  <button type="button" className="rounded-lg bg-white/90 p-1.5 text-brand-700 hover:bg-white" onClick={() => makeCover(i)} disabled={busy} title="Usar como capa">
                    <Star className="h-3.5 w-3.5" />
                  </button>
                )}
                <button type="button" className="rounded-lg bg-white/90 p-1.5 text-ink hover:bg-white disabled:opacity-40" onClick={() => move(i, 1)} disabled={busy || i === photos.length - 1} title="Mover para a direita">
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button type="button" className="rounded-lg bg-white/90 p-1.5 text-red-600 hover:bg-white" onClick={() => remove(i)} disabled={busy} title="Remover foto">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
          {photos.length < MAX_CATALOG_PHOTOS && (
            <div className="flex aspect-square flex-col items-stretch justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong p-3">
              <button type="button" className="btn-secondary w-full py-2 text-xs" onClick={() => fileInput.current?.click()} disabled={busy}>
                <ImagePlus className="h-4 w-4" /> Escolher fotos
              </button>
              <button type="button" className="btn-ghost w-full py-2 text-xs sm:hidden" onClick={() => cameraInput.current?.click()} disabled={busy}>
                <Camera className="h-4 w-4" /> Tirar foto
              </button>
              <p className="text-center text-[11px] text-ink-faint">JPG, PNG ou WEBP</p>
            </div>
          )}
        </div>
        <input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        <p className="mt-2 text-xs text-ink-faint">As fotos são reduzidas automaticamente antes do envio, para abrirem rápido no celular do cliente.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <div>
          <label className="label" htmlFor="cat-name">Nome da peça</label>
          <input id="cat-name" className="input" value={name} maxLength={120} placeholder="Ex.: Placa NFC de avaliação Google" onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="cat-price">Valor (R$)</label>
          <input id="cat-price" className="input" inputMode="decimal" value={price} placeholder="Ex.: 35,00" required onChange={(e) => setPrice(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="cat-desc">Descrição</label>
        <textarea
          id="cat-desc"
          className="input min-h-[100px]"
          maxLength={1500}
          value={description}
          placeholder="Material, tamanho, cores disponíveis, personalização, prazo..."
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <QuantityTiersEditor rows={tierRows} setRows={setTierRows} available={tiersAvailable} disabled={busy} />

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Mostrar no site
      </label>

      {error && <Alert variant="error">{error}</Alert>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {progress && <span className="mr-auto text-sm text-ink-soft">{progress}</span>}
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy && <Spinner />} {item ? 'Salvar alterações' : 'Cadastrar peça'}
        </button>
      </div>
    </form>
  );
}

export default function AdminCatalog() {
  const [items, setItems] = useState<CatalogItem[] | null>(null);
  // null = não foi possível ler as faixas de quantidade
  const [tiers, setTiers] = useState<Record<string, QuantityTier[]> | null>({});
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CatalogItem | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const reload = async () => {
    setLoading(true);
    try {
      const [list, tierMap] = await Promise.all([
        listCatalog({ includeInactive: true }),
        listQuantityTiers().catch(() => null),
      ]);
      setItems(list);
      setTiers(tierMap);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => void reload(), []);

  const run = async (id: string, fn: () => Promise<void>) => {
    setActionError(null);
    setBusyId(id);
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const swap = (i: number, dir: -1 | 1) => {
    if (!items) return;
    const a = items[i];
    const b = items[i + dir];
    if (!b) return;
    // Reatribui a ordem de todos para evitar empates
    const reordered = [...items];
    [reordered[i], reordered[i + dir]] = [b, a];
    void run(a.id, async () => {
      await Promise.all(
        reordered.map((it, k) => (it.sort_order === k ? null : updateCatalogItem(it.id, { sort_order: k }))),
      );
    });
  };

  const missing = !!error && isMissingCatalogTable(error);
  const nextOrder = items?.length ? Math.max(...items.map((i) => i.sort_order)) + 1 : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Catálogo 3D"
        subtitle="Peças que você já produz. Elas aparecem com fotos na página de Impressão 3D."
        action={
          !missing && (
            <div className="flex gap-2">
              <Link to="/produtos/impressao-3d#catalogo" target="_blank" className="btn-secondary">
                <ExternalLink className="h-4 w-4" /> Ver no site
              </Link>
              {editing === null && (
                <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
                  <Plus className="h-4 w-4" /> Nova peça
                </button>
              )}
            </div>
          )
        }
      />

      {missing ? (
        <Alert variant="warning">
          Para usar o catálogo, rode o arquivo <code>supabase/005_catalogo_3d.sql</code> no SQL Editor do Supabase e
          recarregue esta página.
        </Alert>
      ) : (
        <>
          {editing !== null && (
            <CatalogForm
              key={editing === 'new' ? 'new' : editing.id}
              item={editing === 'new' ? null : editing}
              tiers={editing === 'new' ? [] : tiers?.[editing.id] ?? []}
              tiersAvailable={tiers !== null}
              nextOrder={nextOrder}
              onClose={() => setEditing(null)}
              onSaved={() => {
                setEditing(null);
                void reload();
              }}
            />
          )}

          {actionError && <div className="mb-4"><Alert variant="error">{actionError}</Alert></div>}

          {loading && !items ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={getErrorMessage(error)} onRetry={reload} />
          ) : !items?.length ? (
            editing === null && (
              <EmptyState
                icon={<ImagePlus className="h-6 w-6" />}
                title="Nenhuma peça no catálogo ainda"
                description='Clique em "Nova peça" e envie as fotos das peças que você já produz.'
              />
            )
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((it, i) => (
                <article key={it.id} className={`card flex flex-col overflow-hidden p-0 ${it.active ? '' : 'opacity-60'}`}>
                  <div className="relative bg-muted">
                    {it.images[0] ? (
                      <img src={catalogPhotoUrl(it.images[0])} alt={it.name} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex aspect-[4/3] items-center justify-center text-ink-faint"><ImagePlus className="h-8 w-8" /></div>
                    )}
                    <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-ink-soft">
                      {it.images.length} foto{it.images.length === 1 ? '' : 's'}
                    </span>
                    {!it.active && (
                      <span className="absolute left-2 top-2 rounded-full bg-ink px-2 py-0.5 text-[11px] font-medium text-white">Oculta</span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="font-semibold [overflow-wrap:anywhere]">{it.name}</h3>
                    {it.price_from != null ? (
                      <p className="mt-0.5 text-sm text-brand-700">Valor: {formatCurrency(it.price_from)}</p>
                    ) : (
                      <p className="mt-0.5 text-sm font-medium text-red-700">Sem valor — defina o valor para aparecer no site</p>
                    )}
                    {tiers?.[it.id]?.length ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-soft">
                        <Layers className="h-3.5 w-3.5 text-brand-600" />
                        {tiers[it.id].map((t) => `${t.min_qty}+ un. ${formatCurrency(t.unit_price)}`).join(' · ')}
                      </p>
                    ) : null}
                    {it.description && <p className="mt-2 line-clamp-2 text-xs text-ink-soft">{it.description}</p>}
                    <div className="mt-auto flex items-center gap-1 pt-4">
                      <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => { setEditing(it); window.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={busyId !== null}>
                        <Pencil className="h-3.5 w-3.5" /> Editar
                      </button>
                      <button
                        type="button"
                        className="btn-ghost px-2 py-1.5"
                        title={it.active ? 'Ocultar do site' : 'Mostrar no site'}
                        disabled={busyId !== null}
                        onClick={() => run(it.id, () => updateCatalogItem(it.id, { active: !it.active }))}
                      >
                        {busyId === it.id ? <Spinner /> : it.active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                      <button type="button" className="btn-ghost px-2 py-1.5" title="Mover para trás" disabled={busyId !== null || i === 0} onClick={() => swap(i, -1)}>
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <button type="button" className="btn-ghost px-2 py-1.5" title="Mover para frente" disabled={busyId !== null || i === items.length - 1} onClick={() => swap(i, 1)}>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost ml-auto px-2 py-1.5 text-red-600 hover:bg-red-50"
                        title="Excluir peça"
                        disabled={busyId !== null}
                        onClick={() => {
                          if (confirm(`Excluir "${it.name}" e suas fotos do catálogo?`)) void run(it.id, () => deleteCatalogItem(it));
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
