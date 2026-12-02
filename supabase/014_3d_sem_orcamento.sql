-- =====================================================================
-- 014 — Impressão 3D deixa de ser "sob orçamento"
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- NÃO apaga nenhum dado.
--
-- As peças 3D são vendidas pelo Catálogo 3D, com o Valor que o proprietário
-- cadastra no painel. O antigo produto "Impressão 3D" (sem preço, sob orçamento)
-- fica inativo. Pedidos antigos continuam como estão.
-- =====================================================================

update public.products
   set active = false
 where category = 'impressao_3d'
   and pricing_type = 'orcamento'
   and active;
