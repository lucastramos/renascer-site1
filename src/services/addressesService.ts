import { supabase } from '../lib/supabase';

export interface Address {
  id: string;
  user_id: string;
  label: string | null;
  cep: string; // só números
  street: string;
  number: string;
  district: string;
  city: string;
  state: string; // UF
  complement: string | null;
  is_default: boolean;
  created_at: string;
}

export type AddressInput = Pick<Address, 'label' | 'cep' | 'street' | 'number' | 'district' | 'city' | 'state' | 'complement' | 'is_default'>;

export const UFS = [
  ['AC', 'Acre'], ['AL', 'Alagoas'], ['AP', 'Amapá'], ['AM', 'Amazonas'], ['BA', 'Bahia'], ['CE', 'Ceará'],
  ['DF', 'Distrito Federal'], ['ES', 'Espírito Santo'], ['GO', 'Goiás'], ['MA', 'Maranhão'], ['MT', 'Mato Grosso'],
  ['MS', 'Mato Grosso do Sul'], ['MG', 'Minas Gerais'], ['PA', 'Pará'], ['PB', 'Paraíba'], ['PR', 'Paraná'],
  ['PE', 'Pernambuco'], ['PI', 'Piauí'], ['RJ', 'Rio de Janeiro'], ['RN', 'Rio Grande do Norte'],
  ['RS', 'Rio Grande do Sul'], ['RO', 'Rondônia'], ['RR', 'Roraima'], ['SC', 'Santa Catarina'], ['SP', 'São Paulo'],
  ['SE', 'Sergipe'], ['TO', 'Tocantins'],
] as const;

export const ufName = (uf: string) => UFS.find(([s]) => s === uf)?.[1] ?? uf;

export const formatCep = (cep: string) => {
  const d = cep.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/** Endereço em uma linha (é o que vai para o pedido). */
export function addressToText(a: Pick<Address, 'street' | 'number' | 'complement' | 'district' | 'city' | 'state' | 'cep'>) {
  return `${a.street}, nº ${a.number}${a.complement ? ` (${a.complement})` : ''} — ${a.district}, ${a.city}/${a.state} — CEP ${formatCep(a.cep)}`;
}

export function isMissingAddressTable(error: unknown) {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === '42P01' || e?.code === 'PGRST205' || /customer_addresses/.test(e?.message ?? '');
}

export async function listAddresses(userId: string) {
  const { data, error } = await supabase
    .from('customer_addresses')
    .select('*')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Address[];
}

export async function createAddress(userId: string, input: AddressInput) {
  const { error } = await supabase.from('customer_addresses').insert({ ...input, user_id: userId });
  if (error) throw error;
}

export async function updateAddress(id: string, input: Partial<AddressInput>) {
  const { error } = await supabase.from('customer_addresses').update(input).eq('id', id);
  if (error) throw error;
}

export async function deleteAddress(id: string) {
  const { error } = await supabase.from('customer_addresses').delete().eq('id', id);
  if (error) throw error;
}

/** Busca o endereço pelo CEP (ViaCEP, gratuito). Retorna null se não achar. */
export async function lookupCep(cep: string): Promise<Partial<AddressInput> | null> {
  const digits = cep.replace(/\D/g, '');
  if (digits.length !== 8) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    const j = (await res.json()) as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
    if (j.erro) return null;
    return { street: j.logradouro ?? '', district: j.bairro ?? '', city: j.localidade ?? '', state: j.uf ?? '' };
  } catch {
    return null;
  }
}
