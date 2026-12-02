import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SERVICES, type Service } from '../lib/services';
import { whatsappLink } from '../lib/whatsapp';
import { useAsync } from '../hooks/useAsync';
import { getIndexImages, type IndexImages } from '../services/siteSettingsService';

/** Destino de cada item: pedido online, WhatsApp (orçamento) ou contato. */
function ItemLink({ service, className, children }: { service: Service; className: string; children: ReactNode }) {
  if (service.to) return <Link to={service.to} className={className}>{children}</Link>;
  const wa = whatsappLink(`Olá! Vim pelo site e gostaria de um orçamento de ${service.title}.`);
  return wa ? (
    <a href={wa} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
  ) : (
    <Link to="/contato" className={className}>{children}</Link>
  );
}

const CARD =
  'group flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-white transition hover:-translate-y-0.5 hover:border-brand-400/60 hover:shadow-gold sm:rounded-2xl';

/**
 * Índice de produtos: o cliente escolhe o produto pela imagem.
 * No celular fica em 3 colunas (todos visíveis, sem rolagem lateral).
 */
export function ProductIndex() {
  const online = SERVICES.filter((s) => s.to);
  const quote = SERVICES.filter((s) => !s.to);
  // Imagens escolhidas em Painel → Imagens do site (se não escolheu, usa as padrão)
  const { data } = useAsync<IndexImages>(() => getIndexImages().catch(() => ({})), []);
  const chosen = data ?? {};

  const card = (s: Service) => (
    <ItemLink key={s.slug} service={s} className={CARD}>
      <span className="block overflow-hidden bg-black">
        {/* Mostra a parte de cima da arte (a foto); o nome vem logo abaixo */}
        <img
          src={chosen[s.slug] || s.image}
          alt=""
          loading="lazy"
          className={`aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-105 ${chosen[s.slug] ? 'object-center' : 'object-top'}`}
        />
      </span>
      <span className="flex flex-1 flex-col px-2 py-2 sm:px-3 sm:py-2.5">
        <span className="text-xs font-semibold leading-tight sm:text-sm">{s.title}</span>
        <span className={`mt-1 text-[11px] font-medium ${s.to ? 'text-brand-700' : 'text-ink-soft'}`}>
          {s.to ? 'Pedido online' : 'Orçamento'}
        </span>
      </span>
    </ItemLink>
  );

  return (
    <section id="servicos" className="scroll-mt-20 border-b border-line bg-muted/60" aria-labelledby="indice-produtos">
      <div className="container-page py-8 sm:py-10">
        <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Índice de produtos</p>
            <h2 id="indice-produtos" className="mt-2 font-display text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
              O que você <span className="text-gold">procura?</span>
            </h2>
          </div>
          <p className="text-sm text-ink-soft">
            <span className="font-medium text-brand-700">Pedido online</span>: preço na hora.{' '}
            <span className="font-medium text-ink">Orçamento</span>: pelo WhatsApp.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-5 xl:grid-cols-9">
          {online.map(card)}
          {quote.map(card)}
        </div>
      </div>
    </section>
  );
}
