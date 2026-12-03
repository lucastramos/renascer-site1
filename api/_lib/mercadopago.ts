/**
 * Mercado Pago no servidor (Vercel Functions). Nada daqui vai para o navegador.
 *
 * Variáveis de ambiente (Vercel → Settings → Environment Variables):
 *   MP_ACCESS_TOKEN            Access Token do Mercado Pago (secreto)
 *   MP_WEBHOOK_SECRET          Assinatura secreta do webhook (recomendado)
 *   SUPABASE_SERVICE_ROLE_KEY  Chave service_role do Supabase (secreta)
 *   VITE_SUPABASE_URL          já usada pelo site
 *   SITE_URL                   opcional: endereço do site (ex.: https://www.seusite.com.br)
 */
import { createClient } from '@supabase/supabase-js';

export const env = (name: string) => (process.env[name] ?? '').trim();

export function adminDb() {
  const url = env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new HttpError(503, 'Pagamento online ainda não configurado (Supabase).');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export interface MpPayment {
  id: number;
  status: string; // approved, pending, in_process, authorized, rejected, cancelled, refunded, charged_back
  status_detail: string;
  payment_method_id: string;
  payment_type_id: string; // credit_card, debit_card, prepaid_card, bank_transfer...
  transaction_amount: number;
  external_reference: string | null;
  date_approved: string | null;
  date_of_expiration: string | null;
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
}

/**
 * Access Token limpo: tira aspas, "Bearer " e espaços/quebras de linha que às vezes
 * vêm junto quando o valor é colado na Vercel.
 */
export function accessToken() {
  return env('MP_ACCESS_TOKEN')
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/^MP_ACCESS_TOKEN\s*=\s*/i, '')
    .replace(/^Bearer\s+/i, '')
    .replace(/\s+/g, '');
}

/** Formato do token para diagnóstico (nunca o valor). */
export function tokenShape(token: string) {
  return {
    prefix: token.split('-')[0] || '(vazio)',
    length: token.length,
    // Public Key tem o formato TEST-xxxxxxxx-xxxx-... (um UUID); o Access Token é bem maior
    pareceSerPublicKey: /^(TEST|APP_USR)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token),
    caracteresEstranhos: /[^A-Za-z0-9_-]/.test(token),
  };
}

/** Chamada à API do Mercado Pago com o Access Token. */
export async function mpFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = accessToken();
  if (!token) throw new HttpError(503, 'Pagamento online ainda não configurado (Mercado Pago).');
  const res = await fetch(`https://api.mercadopago.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    console.error('Mercado Pago', res.status, JSON.stringify(body));
    if (res.status === 401 || res.status === 403) {
      console.error('MP_ACCESS_TOKEN com formato inesperado?', JSON.stringify(tokenShape(token)));
      throw new HttpError(503, 'O pagamento online está indisponível no momento. Avise a loja pelo WhatsApp.');
    }
    throw new HttpError(res.status >= 500 ? 502 : 400, 'O Mercado Pago não aceitou o pagamento. Confira os dados e tente novamente.');
  }
  return body as T;
}

/** Forma de pagamento do pedido a partir do pagamento do Mercado Pago. */
export function methodOf(p: Pick<MpPayment, 'payment_method_id' | 'payment_type_id'>) {
  if (p.payment_method_id === 'pix' || p.payment_type_id === 'bank_transfer') return 'pix';
  if (p.payment_type_id === 'credit_card') return 'cartao_credito';
  return 'cartao_debito';
}

/** Mensagem para o cliente quando o cartão não passa. */
export function rejectionMessage(detail: string) {
  const map: Record<string, string> = {
    cc_rejected_insufficient_amount: 'O cartão não tem limite ou saldo suficiente.',
    cc_rejected_bad_filled_security_code: 'Código de segurança (CVV) inválido.',
    cc_rejected_bad_filled_date: 'Data de validade inválida.',
    cc_rejected_bad_filled_card_number: 'Número do cartão inválido.',
    cc_rejected_bad_filled_other: 'Confira os dados do cartão.',
    cc_rejected_call_for_authorize: 'O banco pediu autorização: libere a compra no app do banco e tente de novo.',
    cc_rejected_card_disabled: 'Cartão bloqueado ou inativo. Fale com o banco do cartão.',
    cc_rejected_duplicated_payment: 'Este pagamento já foi feito. Confira seu extrato antes de tentar de novo.',
    cc_rejected_high_risk: 'Pagamento recusado por segurança. Tente outro cartão ou pague com Pix.',
    cc_rejected_max_attempts: 'Limite de tentativas atingido. Use outro cartão ou pague com Pix.',
    cc_rejected_blacklist: 'Não foi possível usar este cartão. Tente outro ou pague com Pix.',
  };
  return map[detail] ?? 'Pagamento recusado. Tente outro cartão ou pague com Pix.';
}

/**
 * Grava no pedido o resultado de um pagamento do Mercado Pago.
 * `fresh` = tentativa que o cliente acabou de fazer (passa a ser a tentativa atual do pedido).
 */
export async function applyPayment(p: MpPayment, fresh = false) {
  const orderId = p.external_reference;
  if (!orderId) return;
  const db = adminDb();
  const { data: order, error } = await db
    .from('orders')
    .select('id, total, status, payment_status, payment_reference')
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw error;
  if (!order) return;

  const ref = String(p.id);
  const same = order.payment_reference === ref;
  // Colunas essenciais: sem elas não dá para registrar o pagamento
  const REQUIRED = new Set(['payment_status', 'payment_reference', 'payment_method']);
  const update = async (fields: Record<string, unknown>) => {
    const f = { ...fields };
    // Banco sem alguma coluna opcional (ex.: um SQL antigo não rodado):
    // grava o resto em vez de perder o pagamento.
    for (let i = 0; i < 12; i++) {
      const { error: e } = await db.from('orders').update(f).eq('id', orderId);
      if (!e) return;
      const missing = e.code === 'PGRST204' ? /'([a-z_]+)' column/.exec(e.message)?.[1] : undefined;
      if (!missing || !(missing in f) || REQUIRED.has(missing)) throw e;
      console.error(`orders.${missing} não existe no banco: gravando sem ela (rode supabase/017_colunas_pagamento.sql)`);
      delete f[missing];
    }
  };
  const mp = { mp_status: p.status, mp_status_detail: p.status_detail, mp_updated_at: new Date().toISOString() };

  if (p.status === 'approved') {
    if (order.payment_status === 'pago') {
      if (!same) {
        await update({
          payment_note: `Atenção: pagamento em duplicidade no Mercado Pago (nº ${ref}). Faça o estorno pelo Mercado Pago.`,
        });
      }
      return;
    }
    if (Number(p.transaction_amount) + 0.009 < Number(order.total)) {
      await update({
        ...mp,
        payment_reference: ref,
        payment_note: `Mercado Pago nº ${ref} aprovou ${p.transaction_amount}, mas o pedido é de ${order.total}. Confira antes de produzir.`,
      });
      return;
    }
    await update({
      ...mp,
      payment_reference: ref,
      payment_status: 'pago',
      payment_method: methodOf(p),
      online_payment: true,
      payment_reviewed_at: p.date_approved ?? new Date().toISOString(),
      payment_note:
        `Pago pelo Mercado Pago (nº ${ref}).` +
        (order.status === 'Cancelado' ? ' O pedido estava cancelado: produza ou estorne pelo Mercado Pago.' : ''),
      pix_qr_code: null,
      pix_qr_base64: null,
      pix_expires_at: null,
    });
    return;
  }

  if (p.status === 'refunded' || p.status === 'charged_back') {
    if (same) await update({ ...mp, payment_status: 'reembolsado' });
    return;
  }

  // pending, in_process, rejected, cancelled...: só mexe se ainda não está pago
  // e se for a tentativa atual (um aviso atrasado de uma tentativa antiga não sobrescreve)
  if (order.payment_status === 'pago') return;
  if (!fresh && !same) return;

  const pix = p.point_of_interaction?.transaction_data;
  const isPix = methodOf(p) === 'pix';
  await update({
    ...mp,
    payment_reference: ref,
    online_payment: true,
    payment_method: methodOf(p),
    ...(isPix && p.status === 'pending'
      ? {
          pix_qr_code: pix?.qr_code ?? null,
          pix_qr_base64: pix?.qr_code_base64 ?? null,
          pix_expires_at: p.date_of_expiration ?? null,
        }
      : fresh || isPix
        ? { pix_qr_code: null, pix_qr_base64: null, pix_expires_at: null }
        : {}),
  });
}
