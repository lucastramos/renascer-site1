const env = import.meta.env;

export const config = {
  businessName: env.VITE_BUSINESS_NAME?.trim() || 'Gráfica & 3D',
  whatsappNumber: (env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, ''),
  contactEmail: env.VITE_CONTACT_EMAIL?.trim() || '',
  contactAddress: env.VITE_CONTACT_ADDRESS?.trim() || '',
  contactHours: env.VITE_CONTACT_HOURS?.trim() || '',
  /** Chave PIX exibida para o cliente pagar (CPF, CNPJ, e-mail, telefone ou aleatória). */
  pixKey: env.VITE_PIX_KEY?.trim() || '',
  /** Nome do recebedor, para o cliente conferir no app do banco. */
  pixName: env.VITE_PIX_NAME?.trim() || '',
  /** Public Key do Mercado Pago: com ela o cliente paga Pix/cartão no site. */
  mpPublicKey: env.VITE_MP_PUBLIC_KEY?.trim() || '',
};
