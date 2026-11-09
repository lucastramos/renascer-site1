import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { PackageX } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/ui';
import { CatalogGallery } from '../components/CatalogGallery';
import { ProductConfigurator, type PresetNotes } from '../components/ProductConfigurator';
import { useAsync } from '../hooks/useAsync';
import { findCategoryBySlug } from '../lib/categories';
import { findService } from '../lib/services';
import { listProducts } from '../services/productsService';
import NotFound from './NotFound';

export default function ProductPage() {
  const { slug } = useParams();
  const info = findCategoryBySlug(slug);
  const service = slug ? findService(slug) : undefined;
  const { data, loading, error, reload } = useAsync(
    () => (info ? listProducts({ category: info.category }) : Promise.resolve([])),
    [info?.category],
  );

  const [preset, setPreset] = useState<PresetNotes | null>(null);
  const isPrint3d = info?.category === 'impressao_3d';
  const location = useLocation();
  const navigate = useNavigate();

  const presetFor = (name: string): PresetNotes => ({
    text: `Quero esta peça do catálogo: ${name}.\nQuantidade/cor/personalização: `,
    nonce: Date.now(),
  });

  // Veio do "Quero esta peça" da página inicial: preenche o pedido assim que os produtos carregarem
  const fromHome = (location.state as { catalogItem?: string } | null)?.catalogItem;
  useEffect(() => {
    if (!fromHome || !data?.length) return;
    setPreset(presetFor(fromHome));
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromHome, data]);

  if (!info) return <NotFound />;

  return (
    <div className="container-page py-10 sm:py-14">
      <div className="mb-10 grid gap-8 lg:grid-cols-[1fr_280px] lg:items-center">
        <div>
          <p className="eyebrow">Pedido online</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-5xl">
            <span className="text-gold">{info.label}</span>
          </h1>
          <p className="mt-3 max-w-xl text-lg text-ink-soft">{service?.description ?? info.tagline}</p>
          <p className="mt-2 text-sm text-ink-faint">{info.tagline}</p>
        </div>
        {service && (
          <img
            src={service.image}
            alt={`${info.label} — ${service.description}`}
            className="hidden w-full rounded-2xl border border-line shadow-gold lg:block"
          />
        )}
      </div>

      {isPrint3d && (
        <CatalogGallery
          onOrder={
            data && data.length > 0
              ? (it) => setPreset(presetFor(it.name))
              : undefined
          }
        />
      )}

      {isPrint3d && data && data.length > 0 && (
        <h2 className="mb-5 font-display text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
          Faça seu <span className="text-gold">pedido</span>
        </h2>
      )}

      {loading ? (
        <LoadingState label="Carregando produtos..." />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={<PackageX className="h-6 w-6" />}
          title="Nenhum produto disponível"
          description="No momento não há produtos ativos nesta categoria."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {data.map((p, i) => (
            <ProductConfigurator key={p.id} product={p} presetNotes={i === 0 ? preset : null} />
          ))}
        </div>
      )}
    </div>
  );
}
