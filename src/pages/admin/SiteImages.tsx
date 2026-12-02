import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ImagePlus, RotateCcw, Save, Store } from 'lucide-react';
import { Alert, ErrorState, LoadingState, PageHeader, Spinner } from '../../components/ui';
import { getErrorMessage } from '../../lib/errors';
import { INDEX_SLOTS, KIND_LABEL, optionsFor, type ImageKind, type ImageOption } from '../../lib/imageBank';
import { validateCatalogPhoto } from '../../services/catalogService';
import {
  getIndexImages,
  isMissingSettingsTable,
  saveIndexImages,
  uploadSiteImage,
  type IndexImages,
} from '../../services/siteSettingsService';

type Filter = 'todas' | 'ilustracao' | 'foto';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'ilustracao', label: 'Ilustrações' },
  { value: 'foto', label: 'Fotos' },
];

const KIND_BADGE: Record<ImageKind, string> = {
  atual: 'bg-white/90 text-ink',
  ilustracao: 'bg-black/75 text-[#e8c463]',
  foto: 'bg-white/90 text-ink',
  propria: 'bg-gold text-black',
};

/** Quadro "ícone" padrão da Área do revendedor (igual ao do site). */
function ResellerIcon({ small = false }: { small?: boolean }) {
  return (
    <span className="flex aspect-[4/3] w-full items-center justify-center bg-[radial-gradient(80%_70%_at_70%_20%,rgba(217,174,69,0.4),transparent_65%),linear-gradient(160deg,#141414,#0b0b0c)]">
      <span
        className={`flex items-center justify-center rounded-full border-2 border-[#d9ae45] text-[#e8c463] ${small ? 'h-6 w-6' : 'h-11 w-11'}`}
      >
        <Store className={small ? 'h-3 w-3' : 'h-5 w-5'} />
      </span>
    </span>
  );
}

function OptionTile({
  option,
  selected,
  onSelect,
  onBroken,
}: {
  option: ImageOption | { id: string; kind: 'atual'; src: ''; label: string };
  selected: boolean;
  onSelect: () => void;
  onBroken?: () => void;
}) {
  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`${option.label}${selected ? ' (escolhida)' : ''}`}
        className={`group relative block w-full overflow-hidden rounded-xl border-2 bg-black text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
          selected ? 'border-brand-500 shadow-gold' : 'border-transparent hover:border-brand-300'
        }`}
      >
        {option.src ? (
          <img
            src={option.src}
            alt=""
            loading="lazy"
            onError={onBroken}
            className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <ResellerIcon />
        )}
        <span className={`absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${KIND_BADGE[option.kind]}`}>
          {KIND_LABEL[option.kind]}
        </span>
        {selected && (
          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-gold text-black shadow">
            <Check className="h-4 w-4" />
          </span>
        )}
      </button>
      <p className="mt-1 truncate text-[11px] text-ink-soft" title={option.label}>
        {option.label}
        {'credit' in option && option.credit && (
          <>
            {' · '}
            <a href={option.creditUrl} target="_blank" rel="noreferrer" className="underline hover:text-ink">
              {option.credit}
            </a>
          </>
        )}
      </p>
    </div>
  );
}

function UploadTile({ onUploaded }: { onUploaded: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    const invalid = validateCatalogPhoto(file);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      onUploaded(await uploadSiteImage(file));
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line bg-white text-ink-soft transition hover:border-brand-400 hover:text-ink"
      >
        {busy ? <Spinner className="h-5 w-5" /> : <ImagePlus className="h-6 w-6" />}
        <span className="px-2 text-center text-xs font-medium">{busy ? 'Enviando…' : 'Enviar minha foto'}</span>
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {error && <p className="mt-1 text-[11px] text-red-600">{error}</p>}
    </div>
  );
}

export default function SiteImages() {
  const [saved, setSaved] = useState<IndexImages | null>(null);
  const [draft, setDraft] = useState<IndexImages>({});
  const [loadError, setLoadError] = useState<unknown>(null);
  const [filter, setFilter] = useState<Filter>('todas');
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const v = await getIndexImages();
      setSaved(v);
      setDraft(v);
    } catch (e) {
      setLoadError(e);
    }
  };
  useEffect(() => void load(), []);

  const dirty = useMemo(() => saved != null && JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);

  const choose = (slug: string, src: string | null) => {
    setMessage(null);
    setDraft((d) => {
      const next = { ...d };
      if (src) next[slug] = src;
      else delete next[slug];
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await saveIndexImages(draft);
      setSaved(draft);
      setMessage({ ok: true, text: 'Pronto! As novas imagens já aparecem na página inicial.' });
    } catch (e) {
      setMessage({ ok: false, text: getErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  if (loadError && isMissingSettingsTable(loadError)) {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader title="Imagens do site" />
        <Alert variant="warning">
          Para escolher as imagens, rode o arquivo <code>supabase/011_imagens_do_site.sql</code> no SQL Editor do Supabase e
          recarregue esta página.
        </Alert>
      </div>
    );
  }
  if (loadError) return <ErrorState message={getErrorMessage(loadError)} onRetry={load} />;
  if (!saved) return <LoadingState />;

  return (
    <div className="mx-auto max-w-6xl pb-24">
      <PageHeader
        title="Imagens do site"
        subtitle="Escolha a imagem de cada quadro do “Índice de produtos” da página inicial. Toque numa opção e depois em Salvar."
      />

      {/* Prévia do índice como vai ficar */}
      <div className="card mb-6 p-3 sm:p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Prévia do índice</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {INDEX_SLOTS.map((slot) => {
            const src = draft[slot.slug] ?? optionsFor(slot.slug).find((o) => o.kind === 'atual')?.src;
            return (
              <a key={slot.slug} href={`#img-${slot.slug}`} className="min-w-0 overflow-hidden rounded-lg border border-line bg-white">
                {src ? (
                  <img src={src} alt="" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <ResellerIcon small />
                )}
                <span className="block truncate px-1.5 py-1 text-[10px] font-medium">{slot.title}</span>
              </a>
            );
          })}
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Mostrar">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              filter === f.value ? 'bg-gold text-black' : 'bg-white text-ink-soft ring-1 ring-line hover:text-ink'
            }`}
          >
            {f.label}
          </button>
        ))}
        <span className="text-xs text-ink-soft">Fotos do banco gratuito Unsplash (uso comercial liberado).</span>
      </div>

      <div className="space-y-6">
        {INDEX_SLOTS.map((slot) => {
          const all = optionsFor(slot.slug).filter((o) => !broken.has(o.id));
          const current = draft[slot.slug];
          const known = all.some((o) => o.src === current);
          const options = all.filter(
            (o) => o.kind === 'atual' || filter === 'todas' || o.kind === filter,
          );
          const hasDefaultImage = all.some((o) => o.kind === 'atual');

          return (
            <section key={slot.slug} id={`img-${slot.slug}`} className="card scroll-mt-20 p-3 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold">{slot.title}</h2>
                {current && (
                  <button type="button" className="btn-ghost px-2 text-xs" onClick={() => choose(slot.slug, null)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Voltar à atual
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {!hasDefaultImage && (
                  <OptionTile
                    option={{ id: `${slot.slug}:icone`, kind: 'atual', src: '', label: 'Ícone atual' }}
                    selected={!current}
                    onSelect={() => choose(slot.slug, null)}
                  />
                )}
                {current && !known && (
                  <OptionTile
                    option={{ id: `${slot.slug}:propria`, kind: 'propria', src: current, label: 'Foto enviada por você' }}
                    selected
                    onSelect={() => undefined}
                  />
                )}
                {options.map((o) => (
                  <OptionTile
                    key={o.id}
                    option={o}
                    selected={o.kind === 'atual' ? !current : current === o.src}
                    onSelect={() => choose(slot.slug, o.kind === 'atual' ? null : o.src)}
                    onBroken={() => setBroken((b) => new Set(b).add(o.id))}
                  />
                ))}
                <UploadTile onUploaded={(url) => choose(slot.slug, url)} />
              </div>
            </section>
          );
        })}
      </div>

      {/* Barra de salvar (fixa embaixo) */}
      {(dirty || message) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 backdrop-blur md:left-64">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p className={`text-sm ${message ? (message.ok ? 'text-green-700' : 'text-red-600') : 'text-ink-soft'}`} role="status">
              {message?.text ?? 'Você tem alterações não salvas.'}
            </p>
            {dirty && (
              <div className="flex gap-2">
                <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={() => setDraft(saved)} disabled={saving}>
                  Desfazer
                </button>
                <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={save} disabled={saving}>
                  {saving ? <Spinner /> : <Save className="h-4 w-4" />} Salvar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
