/**
 * Pagamento online pelo Mercado Pago (Pix, cartão de crédito e débito).
 *
 * O formulário do cartão é do próprio Mercado Pago (o número do cartão nunca passa
 * pelo nosso site). O pagamento é criado no servidor do site (api/mp-pagar.ts),
 * com a chave secreta, e confirmado pelo aviso do Mercado Pago (api/mp-webhook.ts).
 */
import { config } from '../lib/config';
import { supabase } from '../lib/supabase';

export const paymentsEnabled = Boolean(config.mpPublicKey);

export interface PixData {
  qr_code: string;
  qr_code_base64: string | null;
  expires_at: string | null;
}

export interface PayResult {
  status: string; // approved, pending, in_process, rejected...
  status_detail?: string;
  message?: string;
  pix?: PixData;
}

/** Envia os dados do formulário do Mercado Pago para o servidor cobrar o pedido. */
export async function payOrder(orderId: string, formData: unknown): Promise<PayResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sua sessão expirou. Entre de novo para pagar.');
  let res: Response;
  try {
    res = await fetch('/api/mp-pagar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId, formData }),
    });
  } catch {
    throw new Error('Sem conexão. Confira sua internet e tente de novo.');
  }
  const body = (await res.json().catch(() => ({}))) as PayResult & { message?: string };
  if (!res.ok) throw new Error(body.message || 'Não foi possível processar o pagamento agora.');
  return body;
}

// ---------------------------------------------------------------- SDK do Mercado Pago

export interface BrickController {
  unmount: () => void;
}

interface MercadoPagoInstance {
  bricks: () => { create: (type: string, containerId: string, settings: unknown) => Promise<BrickController> };
}

declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, options?: { locale?: string }) => MercadoPagoInstance;
  }
}

let sdk: Promise<MercadoPagoInstance> | null = null;

/** Carrega o SDK oficial (https://sdk.mercadopago.com/js/v2) uma única vez. */
export function loadMercadoPago(): Promise<MercadoPagoInstance> {
  if (!config.mpPublicKey) return Promise.reject(new Error('Pagamento online não configurado.'));
  sdk ??= new Promise<MercadoPagoInstance>((resolve, reject) => {
    const ready = () => resolve(new window.MercadoPago!(config.mpPublicKey, { locale: 'pt-BR' }));
    if (window.MercadoPago) return ready();
    const s = document.createElement('script');
    s.src = 'https://sdk.mercadopago.com/js/v2';
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      sdk = null;
      reject(new Error('Não foi possível carregar o Mercado Pago. Confira sua internet e recarregue a página.'));
    };
    document.head.appendChild(s);
  });
  return sdk;
}
