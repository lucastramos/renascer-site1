import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Box } from 'lucide-react';
import { useAsync } from '../hooks/useAsync';
import { catalogPhotoUrl, listCatalog, type CatalogItem } from '../services/catalogService';
import { CatalogLightbox, lowestTier, priceLabel, useResellerTiers } from './CatalogGallery';
import { formatCurrency } from '../lib/format';

const CATALOG_PAGE = '/produtos/impressao-3d';

/**
 * Vitrine do topo da página inicial: as peças 3D já produzidas
 * (cadastradas em Painel → Catálogo 3D). Sem peças cadastradas,
 * mostra a arte de Impressão 3D com link para a página.
 */
export function HomeCatalogShowcase() {
  const navigate = useNavigate();
  const { data, loading } = useAsync(() => listCatalog().catch(() => [] as CatalogItem[]), []);
  const [open, setOpen] = useState<CatalogItem | null>(null);
  const { tiers, isReseller } = useResellerTiers();

  const items = (data ?? []).filter((it) => it.images.length > 0);
  const shown = items.slice(0, 4);

  if (loading && !data) {
    return <div className="aspect-square w-full animate-pulse rounded-3xl bg-muted" aria-hidden />;
  }

  if (shown.length === 0) {
    return (
      <Link
        to={CATALOG_PAGE}
        className="group block overflow-hidden rounded-3xl border border-line shadow-gold transition hover:-translate-y-1"
      >
        <img src="/servicos/impressao-3d.jpg" alt="Impressão 3D — peças, miniaturas e projetos sob medida" className="block w-full" />
      </Link>
    );
  }

  return (
    <section className="rounded-3xl border border-line bg-white p-4 shadow-gold sm:p-5" aria-labelledby="vitrine-3d">
      <div className="mb-4 flex items-end justify-between gap-3 px-1">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Box className="h-3.5 w-3.5" /> Impressão 3D
          </p>
          <h2 id="vitrine-3d" className="mt-1 font-display text-lg font-extrabold uppercase tracking-tight sm:text-xl">
            Peças que <span className="text-gold">já produzimos</span>
          </h2>
        </div>
        <Link to={`${CATALOG_PAGE}#catalogo`} className="hidden shrink-0 items-center gap-1 text-sm font-medium text-brand-700 hover:underline sm:inline-flex">
          Ver todas <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className={`grid gap-3 ${shown.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {shown.map((it, i) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setOpen(it)}
            className={`group relative overflow-hidden rounded-2xl bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
              shown.length === 3 && i === 0 ? 'col-span-2' : ''
            }`}
          >
            <img
              src={catalogPhotoUrl(it.images[0])}
              alt={it.name}
              className={`w-full object-cover transition duration-500 group-hover:scale-105 ${
                shown.length === 3 && i === 0 ? 'aspect-[2/1]' : 'aspect-square'
              }`}
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 pt-10 text-white">
              <span className="line-clamp-2 block text-sm font-semibold leading-tight [overflow-wrap:anywhere]">{it.name}</span>
              <span className="mt-0.5 block text-xs text-[#f0d58c]">
                {lowestTier(tiers[it.id]) != null ? `Revenda desde ${formatCurrency(lowestTier(tiers[it.id]))}` : priceLabel(it)}
              </span>
            </span>
          </button>
        ))}
      </div>

      <Link to={`${CATALOG_PAGE}#catalogo`} className="btn-outline-gold mt-4 w-full py-2.5">
        {items.length > shown.length ? `Ver as ${items.length} peças do catálogo` : 'Ver catálogo e pedir'} <ArrowRight className="h-4 w-4" />
      </Link>

      {open && (
        <CatalogLightbox
          item={open}
          tiers={tiers[open.id]}
          isReseller={isReseller}
          onClose={() => setOpen(null)}
          onOrder={(it) => {
            setOpen(null);
            navigate(CATALOG_PAGE, { state: { catalogItem: it.name } });
          }}
        />
      )}
    </section>
  );
}
