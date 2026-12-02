import { supabase } from '../lib/supabase';

export interface Coupon {
  id: string;
  code: string;
  percent: number;
  partner: string | null;
  active: boolean;
  expires_on: string | null; // AAAA-MM-DD
  created_at: string;
}

export type CouponInput = Pick<Coupon, 'code' | 'percent' | 'partner' | 'active' | 'expires_on'>;

/** Resultado de uso por cupom (pedidos não cancelados). */
export interface CouponStats {
  orders: number;
  revenue: number;
  discount: number;
}

const STORAGE_KEY = 'renascer-cupom';

/** Código no formato aceito pelo banco: letras/números sem acento, _ e -. */
export function normalizeCode(raw: string) {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 30);
}

export function isMissingCouponTable(error: unknown) {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === '42P01' || e?.code === 'PGRST205' || /coupons/.test(e?.message ?? '');
}

// ---------------------------------------------------------------------
// Link de influenciador: ?cupom=CODIGO em qualquer página guarda o cupom
// para ser aplicado automaticamente ao finalizar o pedido.
// ---------------------------------------------------------------------
export function captureCouponFromUrl() {
  try {
    const code = normalizeCode(new URLSearchParams(window.location.search).get('cupom') ?? '');
    if (code.length >= 3) localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* navegador sem armazenamento: o cliente digita o cupom */
  }
}

export function getSavedCoupon(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearSavedCoupon() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignora */
  }
}

/** Valida o cupom no banco (lança erro com a mensagem para o cliente). */
export async function checkCoupon(code: string): Promise<{ code: string; percent: number }> {
  const { data, error } = await supabase.rpc('coupon_lookup', { p_code: normalizeCode(code) });
  if (error) {
    if (/coupon_lookup/.test(error.message) && /(find|exist)/i.test(error.message))
      throw new Error('Cupons ainda não estão disponíveis.');
    throw error;
  }
  const row = (Array.isArray(data) ? data[0] : data) as { code: string; percent: number } | undefined;
  if (!row) throw new Error('Cupom inválido ou inativo.');
  return { code: row.code, percent: Number(row.percent) };
}

// ------------------------------- painel -------------------------------
export async function listCoupons() {
  const { data, error } = await supabase.from('coupons').select('*').order('active', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Coupon[]).map((c) => ({ ...c, percent: Number(c.percent) }));
}

export async function createCoupon(input: CouponInput) {
  const { error } = await supabase.from('coupons').insert({ ...input, code: normalizeCode(input.code) });
  if (error) {
    if (error.code === '23505') throw new Error(`Já existe um cupom com o código ${normalizeCode(input.code)}.`);
    throw error;
  }
}

export async function updateCoupon(id: string, input: Partial<CouponInput>) {
  const { error } = await supabase.from('coupons').update(input).eq('id', id);
  if (error) throw error;
}

export async function deleteCoupon(id: string) {
  const { error } = await supabase.from('coupons').delete().eq('id', id);
  if (error) throw error;
}

/** Pedidos, vendas e descontos por código (o proprietário vê todos os pedidos). */
export async function getCouponStats(): Promise<Record<string, CouponStats>> {
  const { data, error } = await supabase
    .from('orders')
    .select('coupon_code, total, discount_amount, status')
    .not('coupon_code', 'is', null)
    .neq('status', 'Cancelado');
  if (error) throw error;
  const map: Record<string, CouponStats> = {};
  for (const o of (data ?? []) as { coupon_code: string; total: number; discount_amount: number }[]) {
    const s = (map[o.coupon_code] ??= { orders: 0, revenue: 0, discount: 0 });
    s.orders += 1;
    s.revenue += Number(o.total);
    s.discount += Number(o.discount_amount);
  }
  return map;
}

export function couponShareLink(code: string) {
  return `${window.location.origin}/?cupom=${encodeURIComponent(code)}`;
}
