import { useParams } from 'react-router-dom';
import { PackageX } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui';
import { ProductConfigurator } from '../components/ProductConfigurator';
import { useAsync } from '../hooks/useAsync';
import { findCategoryBySlug } from '../lib/categories';
import { listProducts } from '../services/productsService';
import NotFound from './NotFound';

export default function ProductPage() {
  const { slug } = useParams();
  const info = findCategoryBySlug(slug);
  const { data, loading, error, reload } = useAsync(
    () => (info ? listProducts({ category: info.category }) : Promise.resolve([])),
    [info?.category],
  );

  if (!info) return <NotFound />;

  return (
    <div className="container-page py-10">
      <PageHeader title={info.label} subtitle={info.tagline} />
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
          {data.map((p) => (
            <ProductConfigurator key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
