const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

export const formatCurrency = (value: number | string | null | undefined) =>
  currency.format(Number(value ?? 0));

export const formatNumber = (value: number | string | null | undefined) => number.format(Number(value ?? 0));

export const formatArea = (value: number | string | null | undefined) =>
  `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(Number(value ?? 0))} m²`;

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export const formatOrderCode = (code: number) => `#${code}`;

/** Aceita "1,5" ou "1.5". Retorna NaN se inválido. */
export const parseDecimal = (value: string) => {
  const normalized = value.trim().replace(/\s/g, '').replace(',', '.');
  if (normalized === '') return NaN;
  return Number(normalized);
};
