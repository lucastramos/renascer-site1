/**
 * Banco de imagens do "Índice de produtos" (página inicial).
 * O proprietário escolhe uma opção por produto em Painel → Imagens do site.
 *
 * - Ilustrações: artes originais da Gráfica Renascer (em /public/servicos/ilustracoes).
 * - Fotos: banco gratuito Unsplash (licença Unsplash: uso comercial livre, sem precisar de crédito).
 */
export type ImageKind = 'atual' | 'ilustracao' | 'foto' | 'propria';

export interface ImageOption {
  id: string;
  kind: ImageKind;
  src: string;
  label: string;
  credit?: string;
  creditUrl?: string;
}

export interface IndexSlot {
  slug: string;
  title: string;
}

/** Os 9 quadros do índice, na ordem em que aparecem no site. */
export const INDEX_SLOTS: IndexSlot[] = [
  { slug: 'banners', title: 'Banners' },
  { slug: 'adesivos', title: 'Adesivos' },
  { slug: 'impressao-3d', title: 'Impressão 3D' },
  { slug: 'revendedor', title: 'Área do revendedor' },
  { slug: 'placas-fachadas', title: 'Placas e fachadas' },
  { slug: 'lonas', title: 'Lonas' },
  { slug: 'cartoes-de-visita', title: 'Cartões de visita' },
  { slug: 'panfletos', title: 'Panfletos' },
  { slug: 'outros-produtos', title: 'Outros produtos' },
];

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=640&h=480&q=70`;

type PhotoSeed = [id: string, author: string, label: string];

const PHOTOS: Record<string, PhotoSeed[]> = {
  banners: [
    ['1693031630369-bd429a57f115', 'Geri Sakti', 'Impressora de grande formato'],
    ['1693031630146-568e2f72db0e', 'Geri Sakti', 'Impressão de banner'],
    ['1503694978374-8a2fa686963a', 'Bank Phrom', 'Plotter imprimindo'],
    ['1557858310-9052820906f7', 'Eleni Afiontzi', 'Painel de propaganda na rua'],
  ],
  adesivos: [
    ['1621252756235-7f37e5e5125e', 'Jon Tyson', 'Parede de adesivos coloridos'],
    ['1625768376503-68d2495d78c5', 'Marc Newberry', 'Adesivos variados'],
    ['1572950947476-26a6e4111e80', 'Darya Tryfanava', 'Cartela de adesivos'],
    ['1543123452-278551b0e9a7', 'Sam Roman', 'Coleção de adesivos'],
    ['1583225214464-9296029427aa', 'Bruno Figueiredo', 'Adesivos na parede'],
  ],
  'impressao-3d': [
    ['1758435170505-e9b2772348c1', 'Jakub Żerdzicki', 'Impressora 3D trabalhando'],
    ['1758387836566-6a342434f5b4', 'Jakub Żerdzicki', 'Bico da impressora 3D'],
    ['1758387933125-5ac945b4e2cd', 'Jakub Żerdzicki', 'Peça sendo impressa'],
    ['1611117775350-ac3950990985', 'Minku Kang', 'Impressora 3D'],
    ['1761454165168-cfdf007c6a31', 'Kenneth Li', 'Peças impressas em 3D'],
  ],
  revendedor: [
    ['1773525912476-213bff96b8a4', 'Anthony Roberts', 'Gráfica em produção'],
    ['1773525912431-ee1eff5e1ab9', 'Anthony Roberts', 'Material impresso'],
    ['1750537735437-847075c29538', 'Jacqueline Brandwayn', 'Pilhas de impressos'],
    ['1758183961426-88d64eb5f787', 'Aleksandr Galichkin', 'Produção gráfica'],
  ],
  'placas-fachadas': [
    ['1528698827591-e19ccd7bc23d', 'Tem Rysh', 'Fachada de loja'],
    ['1580554430120-94cfcb3adf25', 'Marcus Loke', 'Letreiro de fachada'],
    ['1583968300292-46b9da50309d', 'Hana Fleur', 'Fachada de cafeteria'],
    ['1472898965229-f9b06b9c9bbe', 'Finn Hackshaw', 'Placa luminosa'],
  ],
  lonas: [
    ['1676474506722-4bf98059b74a', 'Fancy Walls', 'Painel de grande formato'],
    ['1763256552751-db613582fb2c', 'Anthony Sebbo', 'Instalação de painel'],
    ['1715059382493-213b706e95f3', 'Jakub Żerdzicki', 'Impressão em rolo'],
    ['1777022335097-4a1825907364', 'Val Vesa', 'Painéis de propaganda'],
  ],
  'cartoes-de-visita': [
    ['1628891439478-c613e85af7d6', 'Giorgio Trovato', 'Cartões de visita'],
    ['1718670013921-2f144aba173a', 'Julian Tong', 'Cartão em destaque'],
    ['1718670013988-c6e3edb92345', 'Julian Tong', 'Cartões empilhados'],
    ['1777652918682-dec5c79d1301', 'Vagaro', 'Cartão na mão'],
    ['1599590984817-0c15f31b1fa5', 'THLT LCX', 'Cartões sobre a mesa'],
  ],
  panfletos: [
    ['1770274484406-09405c9c01df', 'moniek van rosse', 'Panfletos impressos'],
    ['1761586631743-768b1b75ecdc', 'Sinthujan Thangavelu', 'Parede de cartazes'],
    ['1583407723467-9b2d22504831', 'Jazmin Quaynor', 'Folhetos'],
    ['1572375992501-4b0892d50c69', 'Murat Onder', 'Cartazes'],
  ],
  'outros-produtos': [
    ['1780568107682-537870a1fa08', 'Kellen Barnes', 'Canecas personalizadas'],
    ['1773578256268-f2137f749e54', 'Trista Le', 'Bonés personalizados'],
    ['1620312651624-daa7fd330438', 'Jon Tyson', 'Caneca branca'],
    ['1766079234360-cb31e05da1c5', 'Raymond Yeung', 'Brindes'],
  ],
};

/** Imagem que já está no site hoje (antes de escolher). */
const CURRENT: Record<string, string> = {
  banners: '/servicos/banners.jpg',
  adesivos: '/servicos/adesivos.jpg',
  'impressao-3d': '/servicos/impressao-3d.jpg',
  'placas-fachadas': '/servicos/placas-fachadas.jpg',
  lonas: '/servicos/lonas.jpg',
  'cartoes-de-visita': '/servicos/cartoes-de-visita.jpg',
  panfletos: '/servicos/panfletos.jpg',
  'outros-produtos': '/servicos/outros-produtos.jpg',
};

export function optionsFor(slug: string): ImageOption[] {
  const list: ImageOption[] = [];
  if (CURRENT[slug]) list.push({ id: `${slug}:atual`, kind: 'atual', src: CURRENT[slug], label: 'Imagem atual' });
  for (const tone of ['escuro', 'claro'] as const) {
    list.push({
      id: `${slug}:ilustracao-${tone}`,
      kind: 'ilustracao',
      src: `/servicos/ilustracoes/${slug}-${tone}.svg`,
      label: tone === 'escuro' ? 'Ilustração preta e dourada' : 'Ilustração clara',
    });
  }
  for (const [id, author, label] of PHOTOS[slug] ?? []) {
    list.push({
      id: `${slug}:foto-${id}`,
      kind: 'foto',
      src: unsplash(id),
      label,
      credit: author,
      creditUrl: `https://unsplash.com/photos/${id}?utm_source=grafica_renascer&utm_medium=referral`,
    });
  }
  return list;
}

export const KIND_LABEL: Record<ImageKind, string> = {
  atual: 'Atual',
  ilustracao: 'Ilustração',
  foto: 'Foto',
  propria: 'Sua foto',
};
