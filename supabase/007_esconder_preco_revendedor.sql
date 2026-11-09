-- =====================================================================
-- 007 — Esconde o preço de revendedor (por m²) de quem não é revendedor
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Requer o 004_preco_lojista.sql já executado. Não apaga nenhum dado.
--
-- Antes: a coluna products.reseller_price_per_m2 podia ser lida por qualquer
-- visitante pela API (não aparecia na tela, mas era acessível).
-- Agora: visitantes e clientes comuns leem todas as colunas MENOS essa.
-- O preço de revendedor só sai pela função get_reseller_prices(), que
-- responde apenas ao proprietário e a revendedores aprovados.
-- (A cobrança já era calculada no banco: cliente comum nunca pagou preço de revendedor.)
-- =====================================================================

create or replace function public.is_approved_reseller()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
     where id = auth.uid() and reseller_status = 'aprovado'
  );
$$;

revoke execute on function public.is_approved_reseller() from public, anon;
grant  execute on function public.is_approved_reseller() to authenticated;

-- Leitura por coluna: tudo, exceto o preço de revendedor
revoke select on public.products from anon, authenticated;
grant  select (id, name, category, description, pricing_type, price_per_m2, active, created_at, updated_at)
  on public.products to anon, authenticated;

-- Preço de revendedor: só para o proprietário e revendedores aprovados
create or replace function public.get_reseller_prices()
returns table (id uuid, reseller_price_per_m2 numeric)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.reseller_price_per_m2
    from public.products p
   where (public.is_admin() or public.is_approved_reseller())
     and (p.active or public.is_admin());
$$;

revoke execute on function public.get_reseller_prices() from public, anon;
grant  execute on function public.get_reseller_prices() to authenticated;
