/**
 * POST /api/mp-webhook — aviso do Mercado Pago quando um pagamento muda (Pix pago, estorno...).
 * O conteúdo do aviso não é confiável por si só: buscamos o pagamento na API do
 * Mercado Pago e só então atualizamos o pedido. Se MP_WEBHOOK_SECRET estiver
 * configurada, a assinatura do aviso também é conferida.
 */
import { HttpError, applyPayment, env, json, mpFetch, type MpPayment } from './_lib/mercadopago.js';

async function hmacHex(secret: string, message: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Confere o cabeçalho x-signature ("ts=...,v1=..."). */
async function validSignature(req: Request, dataId: string) {
  const secret = env('MP_WEBHOOK_SECRET');
  if (!secret) return true;
  const header = req.headers.get('x-signature') ?? '';
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.trim().split('=') as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const requestId = req.headers.get('x-request-id');
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifest = `id:${id};${requestId ? `request-id:${requestId};` : ''}ts:${parts.ts};`;
  return (await hmacHex(secret, manifest)) === parts.v1;
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } };
    const type = url.searchParams.get('type') ?? body.type ?? url.searchParams.get('topic') ?? body.topic;
    const dataId = String(url.searchParams.get('data.id') ?? body.data?.id ?? url.searchParams.get('id') ?? '');

    if (type !== 'payment' || !/^\d+$/.test(dataId)) return json(200, { ignored: true });
    // O Mercado Pago manda dois tipos de aviso: o "Webhook" (com assinatura) e o
    // "Feed"/IPN do endereço de notificação do pagamento (sem assinatura que confira).
    // Nenhum dos dois é confiável sozinho: o que vale é o pagamento consultado
    // abaixo na API do Mercado Pago, com o nosso Access Token. Por isso uma
    // assinatura que não confere só fica registrada, sem bloquear o aviso.
    if (!(await validSignature(req, dataId))) {
      console.warn('mp-webhook: aviso sem assinatura válida; conferindo o pagamento na API', dataId);
    }

    const payment = await mpFetch<MpPayment>(`/v1/payments/${dataId}`);
    await applyPayment(payment);
    return json(200, { ok: true });
  } catch (e) {
    console.error('mp-webhook', e);
    // Erro: responde 500 para o Mercado Pago tentar de novo mais tarde
    return json(e instanceof HttpError ? e.status : 500, { ok: false });
  }
}

// O Mercado Pago testa o endereço às vezes com GET
export function GET() {
  return json(200, { ok: true });
}
