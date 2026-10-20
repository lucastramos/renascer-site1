/**
 * Vitrine de serviços da página inicial (artes em /public/servicos).
 * Itens com `to` abrem o configurador de pedido online;
 * os demais abrem o WhatsApp com o pedido de orçamento já escrito.
 */
export interface Service {
  slug: string;
  title: string;
  description: string;
  image: string;
  /** Rota do configurador online (quando existe). */
  to?: string;
}

export const SERVICES: Service[] = [
  {
    slug: 'banners',
    title: 'Banners',
    description: 'Divulgue sua marca com qualidade e grande impacto visual.',
    image: '/servicos/banners.jpg',
    to: '/produtos/banners',
  },
  {
    slug: 'adesivos',
    title: 'Adesivos',
    description: 'Personalize produtos, embalagens e ambientes.',
    image: '/servicos/adesivos.jpg',
    to: '/produtos/adesivos',
  },
  {
    slug: 'impressao-3d',
    title: 'Impressão 3D',
    description: 'Peças, miniaturas, personalizados e projetos sob medida.',
    image: '/servicos/impressao-3d.jpg',
    to: '/produtos/impressao-3d',
  },
  {
    slug: 'placas-fachadas',
    title: 'Placas e fachadas',
    description: 'Destaque sua marca com comunicação visual de alto nível.',
    image: '/servicos/placas-fachadas.jpg',
  },
  {
    slug: 'lonas',
    title: 'Lonas',
    description: 'Resistência e durabilidade para ambientes internos e externos.',
    image: '/servicos/lonas.jpg',
  },
  {
    slug: 'cartoes-de-visita',
    title: 'Cartões de visita',
    description: 'Profissionalismo em cada detalhe.',
    image: '/servicos/cartoes-de-visita.jpg',
  },
  {
    slug: 'panfletos',
    title: 'Panfletos',
    description: 'Mais alcance para a sua divulgação.',
    image: '/servicos/panfletos.jpg',
  },
  {
    slug: 'outros-produtos',
    title: 'Outros produtos',
    description: 'Soluções completas para o seu negócio.',
    image: '/servicos/outros-produtos.jpg',
  },
];

export const findService = (slug: string) => SERVICES.find((s) => s.slug === slug);
