import { supabase } from '../lib/supabase';

/** Cliente: pede para virar revendedor (fica "pendente" até o proprietário aprovar). */
export async function requestReseller(company: string, document: string) {
  const { error } = await supabase.rpc('request_reseller', { p_company: company, p_document: document });
  if (error) throw error;
}

/** Admin: aprova (com % de desconto) ou recusa um revendedor. */
export async function reviewReseller(userId: string, approve: boolean, discount = 0) {
  const { error } = await supabase.rpc('review_reseller', {
    p_user: userId,
    p_approve: approve,
    p_discount: discount,
  });
  if (error) throw error;
}

/** Quantos pedidos de revendedor aguardam aprovação. */
export async function countPendingResellers() {
  const { count, error } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('reseller_status', 'pendente');
  if (error) throw error;
  return count ?? 0;
}

/** Formata CNPJ/CPF para exibição. */
export function formatDocument(doc: string | null | undefined) {
  const d = (doc ?? '').replace(/\D/g, '');
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return doc ?? '';
}
