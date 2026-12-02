import type { Category } from '../types';

export interface CategoryInfo {
  slug: string;
  category: Category;
  label: string;
  tagline: string;
}

export const CATEGORIES: CategoryInfo[] = [
  {
    slug: 'banners',
    category: 'banner',
    label: 'Banners',
    tagline: 'Impressos sob medida, com preço calculado pela área.',
  },
  {
    slug: 'adesivos',
    category: 'adesivo',
    label: 'Adesivos',
    tagline: 'Adesivos no tamanho exato que você precisa.',
  },
  {
    slug: 'impressao-3d',
    category: 'impressao_3d',
    label: 'Impressão 3D',
    tagline: 'Escolha uma peça do catálogo e compre pelo site.',
  },
];

export const CATEGORY_LABEL: Record<Category, string> = {
  banner: 'Banner',
  adesivo: 'Adesivo',
  impressao_3d: 'Impressão 3D',
};

export const findCategoryBySlug = (slug?: string) => CATEGORIES.find((c) => c.slug === slug);
