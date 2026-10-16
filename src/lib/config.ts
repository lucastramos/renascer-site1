const env = import.meta.env;

export const config = {
  businessName: env.VITE_BUSINESS_NAME?.trim() || 'Gráfica & 3D',
  whatsappNumber: (env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, ''),
  contactEmail: env.VITE_CONTACT_EMAIL?.trim() || '',
  contactAddress: env.VITE_CONTACT_ADDRESS?.trim() || '',
  contactHours: env.VITE_CONTACT_HOURS?.trim() || '',
};
