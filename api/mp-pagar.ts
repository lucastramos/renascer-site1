/**
 * POST /api/mp-pagar — o cliente paga um pedido (Pix, crédito ou débito).
 * Corpo: { orderId, formData } (formData vem do formulário do Mercado Pago no site).
 * O valor cobrado é SEMPRE o total do pedido no banco, nunca o que o navegador manda.
 */
import { HttpError, adminDb, applyPayment, env, json, mpFetch, rejectionMessage, type MpPayment } from './_lib/mercadopago.js';

interface FormData {
  token?: string;
  issuer_id?: string | number;
  payment_method_id?: string;
  installments?: number;
  payer?: { email?: string; identification?: { type?: string; number?: string } };
}

const siteUrl = (req: Request) => (env('SITE_URL') || new URL(req.url).origin).replace(/\/+$/, '');

export async function POST(req: Request) {
  try {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) throw new HttpError(401, 'Faça login para pagar.');

    const db = adminDb();
    const { data: auth } = await db.auth.getUser(token);
    const user = auth?.user;
    if (!user) throw new HttpError(401, 'Sua sessão expirou. Entre de novo para pagar.');

    const body = (await req.json().catch(() => null)) as { orderId?: string; formData?: FormData } | null;
    const f = body?.formData ?? {};
    if (!body?.orderId || !f.payment_method_id) throw new HttpError(400, 'Dados do pagamento incompletos.');

    const { data: order, error } = await db
      .from('orders')
      .select('id, code, customer_id, total, status, payment_status, has_pending_quote, mp_status, pix_qr_code, pix_qr_base64, pix_expires_at')
      .eq('id', body.orderId)
      .maybeSingle();
    if (error) throw error;
    if (!order || order.customer_id !== user.id) throw new HttpError(404, 'Pedido não encontrado.');
    if (order.status === 'Cancelado') throw new HttpError(400, 'Este pedido foi cancelado.');
    if (order.has_pending_quote) throw new HttpError(400, 'Aguarde o valor dos itens antes de pagar.');
    if (order.payment_status === 'pago') throw new HttpError(400, 'Este pedido já está pago.');
    if (order.payment_status === 'em_analise') throw new HttpError(400, 'Seu comprovante já está em análise.');
    const amount = Math.round(Number(order.total) * 100) / 100;
    if (!(amount > 0)) throw new HttpError(400, 'Pedido sem valor a pagar.');

    const isPix = f.payment_method_id === 'pix';

    // Pix já gerado e ainda válido: devolve o mesmo (não cria cobrança repetida)
    if (isPix && order.mp_status === 'pending' && order.pix_qr_code && (!order.pix_expires_at || new Date(order.pix_expires_at) > new Date())) {
      return json(200, {
        status: 'pending',
        pix: { qr_code: order.pix_qr_code, qr_code_base64: order.pix_qr_base64, expires_at: order.pix_expires_at },
      });
    }

    if (!isPix && !f.token) throw new HttpError(400, 'Confira os dados do cartão.');

    const site = siteUrl(req);
    const ident = f.payer?.identification;
    const payment = await mpFetch<MpPayment>('/v1/payments', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        transaction_amount: amount,
        description: `Pedido #${order.code}`,
        external_reference: order.id,
        statement_descriptor: (env('VITE_BUSINESS_NAME') || 'GRAFICA').normalize('NFD').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 13) || undefined,
        ...(site.startsWith('https://') ? { notification_url: `${site}/api/mp-webhook` } : {}),
        payment_method_id: f.payment_method_id,
        payer: {
          email: f.payer?.email || user.email,
          ...(ident?.number ? { identification: { type: ident.type || 'CPF', number: String(ident.number).replace(/\D/g, '') } } : {}),
        },
        ...(isPix
          ? {}
          : {
              token: f.token,
              installments: Math.max(1, Number(f.installments) || 1),
              ...(f.issuer_id ? { issuer_id: f.issuer_id } : {}),
            }),
      }),
    });

    await applyPayment(payment, true);

    const pix = payment.point_of_interaction?.transaction_data;
    return json(200, {
      status: payment.status,
      status_detail: payment.status_detail,
      ...(payment.status === 'rejected' ? { message: rejectionMessage(payment.status_detail) } : {}),
      ...(isPix && pix ? { pix: { qr_code: pix.qr_code, qr_code_base64: pix.qr_code_base64, expires_at: payment.date_of_expiration } } : {}),
    });
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { message: e.message });
    console.error('mp-pagar', e);
    return json(500, { message: 'Não foi possível processar o pagamento agora. Tente novamente em instantes.' });
  }
}
