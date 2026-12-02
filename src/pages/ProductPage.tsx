import { useParams } from 'react-router-dom';
import { MessageCircle, PackageX } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/ui';
import { CatalogGallery } from '../components/CatalogGallery';
import { ProductConfigurator } from '../components/ProductConfigurator';
import { useAsync } from '../hooks/useAsync';
import { findCategoryBySlug } from '../lib/categories';
import { findService } from '../lib/services';
import { whatsappLink } from '../lib/whatsapp';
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

  const isPrint3d = info?.category === 'impressao_3d';
  const customWa = whatsappLink('Olá! Quero orçar uma peça 3D personalizada.');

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
        <>
          <CatalogGallery />
          <section className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold">Precisa de uma peça personalizada?</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Mande a ideia, a foto ou o arquivo (STL) pelo WhatsApp e fazemos o orçamento.
              </p>
            </div>
            {customWa && (
              <a href={customWa} target="_blank" rel="noopener noreferrer" className="btn-secondary shrink-0">
                <MessageCircle className="h-4 w-4" /> Pedir orçamento no WhatsApp
              </a>
            )}
          </section>
        </>
      )}

      {isPrint3d ? null : loading ? (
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
          {data.map((p) => (
            <ProductConfigurator key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
