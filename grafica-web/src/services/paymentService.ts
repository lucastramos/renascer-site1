/**
 * Camada isolada para pagamentos online — AINDA NÃO IMPLEMENTADA.
 *
 * Para ativar no futuro (ex.: Mercado Pago, Stripe, Pix):
 * 1. Crie uma Supabase Edge Function que gere a cobrança com a chave secreta do provedor.
 * 2. Implemente `PaymentProvider` chamando essa função.
 * 3. Receba o webhook do provedor na Edge Function e atualize
 *    orders.payment_status / payment_method / payment_reference.
 * Nenhuma chave secreta deve ficar no front-end.
 */
export interface PaymentProvider {
  createCheckout(orderId: string): Promise<{ redirectUrl: string }>;
}

export const paymentsEnabled = false;

export async function startPayment(_orderId: string): Promise<{ redirectUrl: string }> {
  throw new Error('Pagamento online ainda não está disponível.');
}
