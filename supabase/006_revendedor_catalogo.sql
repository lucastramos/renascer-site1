-- =====================================================================
-- 006 — Preço por quantidade para REVENDEDORES no Catálogo 3D
--       + textos do banco trocados de "lojista" para "revendedor"
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Requer o 003_lojistas.sql e o 005_catalogo_3d.sql já executados. Não apaga nenhum dado.
--
-- As faixas ficam numa tabela separada: só o proprietário e revendedores
-- APROVADOS conseguem ler. Visitantes e clientes comuns não veem esses preços.
-- =====================================================================

create table if not exists public.catalog_reseller_prices (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid not null references public.catalog_items(id) on delete cascade,
  min_qty    integer not null check (min_qty >= 1),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  unique (item_id, min_qty)
);

create index if not exists catalog_reseller_prices_item_idx on public.catalog_reseller_prices (item_id, min_qty);

-- Revendedor aprovado (quem está logado)?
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

alter table public.catalog_reseller_prices enable row level security;

drop policy if exists catalog_rp_select on public.catalog_reseller_prices;
create policy catalog_rp_select on public.catalog_reseller_prices for select to authenticated
  using (public.is_admin() or public.is_approved_reseller());

drop policy if exists catalog_rp_insert on public.catalog_reseller_prices;
create policy catalog_rp_insert on public.catalog_reseller_prices for insert to authenticated
  with check (public.is_admin());

drop policy if exists catalog_rp_update on public.catalog_reseller_prices;
create policy catalog_rp_update on public.catalog_reseller_prices for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists catalog_rp_delete on public.catalog_reseller_prices;
create policy catalog_rp_delete on public.catalog_reseller_prices for delete to authenticated
  using (public.is_admin());

grant select, insert, update, delete on public.catalog_reseller_prices to authenticated;

-- ---------------------------------------------------------------------
-- Mensagens de erro do cadastro: "lojista" → "revendedor"
-- ---------------------------------------------------------------------
create or replace function public.request_reseller(p_company text, p_document text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_doc text := regexp_replace(coalesce(p_document, ''), '\D', '', 'g');
  v_status text;
begin
  if v_uid is null then
    raise exception 'Faça login para solicitar o cadastro de revendedor.';
  end if;
  if length(trim(coalesce(p_company, ''))) < 2 then
    raise exception 'Informe o nome da loja ou empresa.';
  end if;
  if length(v_doc) not in (11, 14) then
    raise exception 'Informe um CNPJ (14 dígitos) ou CPF (11 dígitos) válido.';
  end if;

  select reseller_status into v_status from public.profiles where id = v_uid for update;
  if v_status = 'pendente' then
    raise exception 'Sua solicitação já está em análise.';
  elsif v_status = 'aprovado' then
    raise exception 'Você já é revendedor.';
  end if;

  update public.profiles
     set company_name          = left(trim(p_company), 120),
         company_document      = v_doc,
         reseller_status       = 'pendente',
         reseller_requested_at = now(),
         reseller_reviewed_at  = null
   where id = v_uid;
end;
$$;
