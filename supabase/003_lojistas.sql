-- =====================================================================
-- 003 — Área do lojista (revendedores com desconto)
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Não apaga nenhum dado.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Dados de lojista no perfil
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists reseller_status       text not null default 'nenhum',
  add column if not exists reseller_discount     numeric(5,2) not null default 0,
  add column if not exists company_name          text,
  add column if not exists company_document      text,
  add column if not exists reseller_requested_at timestamptz,
  add column if not exists reseller_reviewed_at  timestamptz;

alter table public.profiles drop constraint if exists profiles_reseller_status_check;
alter table public.profiles add constraint profiles_reseller_status_check
  check (reseller_status in ('nenhum', 'pendente', 'aprovado', 'recusado'));

alter table public.profiles drop constraint if exists profiles_reseller_discount_check;
alter table public.profiles add constraint profiles_reseller_discount_check
  check (reseller_discount >= 0 and reseller_discount <= 90);

-- Desconto aplicado em cada pedido (fica registrado mesmo se o desconto mudar depois)
alter table public.orders add column if not exists discount_percent numeric(5,2) not null default 0;

-- ---------------------------------------------------------------------
-- 2. Cliente pede para virar lojista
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
    raise exception 'Faça login para solicitar o cadastro de lojista.';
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
    raise exception 'Você já é lojista.';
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

-- ---------------------------------------------------------------------
-- 3. Proprietário aprova (com % de desconto) ou recusa
-- ---------------------------------------------------------------------
create or replace function public.review_reseller(p_user uuid, p_approve boolean, p_discount numeric default 0)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito ao proprietário.';
  end if;
  if p_approve and (p_discount is null or p_discount <= 0 or p_discount > 90) then
    raise exception 'Informe um desconto entre 1%% e 90%%.';
  end if;

  update public.profiles
     set reseller_status      = case when p_approve then 'aprovado' else 'recusado' end,
         reseller_discount    = case when p_approve then round(p_discount, 2) else 0 end,
         reseller_reviewed_at = now()
   where id = p_user;
  if not found then
    raise exception 'Cliente não encontrado.';
  end if;
end;
$$;

revoke execute on function public.request_reseller(text, text) from public, anon;
grant  execute on function public.request_reseller(text, text) to authenticated;
revoke execute on function public.review_reseller(uuid, boolean, numeric) from public, anon;
grant  execute on function public.review_reseller(uuid, boolean, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Criação do pedido aplicando o desconto do lojista aprovado
--    (mesma função de antes + desconto no preço por m²)
-- ---------------------------------------------------------------------
create or replace function public.create_order(
  p_delivery_method  text,
  p_delivery_address text,
  p_notes            text,
  p_items            jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_order_id uuid;
  v_item     jsonb;
  v_product  public.products%rowtype;
  v_w        numeric;
  v_h        numeric;
  v_qty      integer;
  v_area     numeric;
  v_unit     numeric;
  v_sub      numeric;
  v_path     text;
  v_discount numeric := 0;
begin
  if v_uid is null then
    raise exception 'Faça login para enviar o pedido.';
  end if;
  if p_delivery_method not in ('entrega', 'retirada') then
    raise exception 'Forma de entrega inválida.';
  end if;
  if p_delivery_method = 'entrega' and coalesce(trim(p_delivery_address), '') = '' then
    raise exception 'Informe o endereço de entrega.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'O carrinho está vazio.';
  end if;

  -- Desconto só para lojista aprovado
  select case when reseller_status = 'aprovado' then coalesce(reseller_discount, 0) else 0 end
    into v_discount
    from public.profiles where id = v_uid;
  v_discount := coalesce(v_discount, 0);

  insert into public.orders (customer_id, delivery_method, delivery_address, notes, discount_percent)
  values (v_uid, p_delivery_method,
          case when p_delivery_method = 'entrega' then nullif(trim(p_delivery_address), '') end,
          nullif(trim(p_notes), ''),
          v_discount)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_product from public.products
     where id = (v_item ->> 'product_id')::uuid and active;
    if not found then
      raise exception 'Um dos produtos do carrinho não está mais disponível.';
    end if;

    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    if v_qty < 1 then
      raise exception 'Quantidade inválida.';
    end if;

    v_path := nullif(v_item ->> 'file_path', '');
    if v_path is not null and split_part(v_path, '/', 1) <> v_uid::text then
      raise exception 'Arquivo de arte inválido.';
    end if;

    v_w := nullif(v_item ->> 'width_m', '')::numeric;
    v_h := nullif(v_item ->> 'height_m', '')::numeric;

    if v_product.pricing_type = 'm2' then
      if v_w is null or v_h is null or v_w <= 0 or v_h <= 0 then
        raise exception 'Medidas inválidas para %.', v_product.name;
      end if;
    end if;

    v_area := case when v_w > 0 and v_h > 0 then round(v_w * v_h, 4) end;

    if v_product.pricing_type = 'm2' and v_product.price_per_m2 is not null then
      v_unit := round(v_product.price_per_m2 * (1 - v_discount / 100), 2);
      v_sub  := round(v_w * v_h * v_unit * v_qty, 2);
    else
      v_unit := null;
      v_sub  := null;  -- sob orçamento
    end if;

    insert into public.order_items
      (order_id, product_id, product_name, category, width_m, height_m, area_m2,
       quantity, unit_price, subtotal, notes, file_path, file_name)
    values
      (v_order_id, v_product.id, v_product.name, v_product.category, v_w, v_h, v_area,
       v_qty, v_unit, v_sub, nullif(trim(v_item ->> 'notes'), ''), v_path,
       nullif(v_item ->> 'file_name', ''));
  end loop;

  return v_order_id;
end;
$$;

revoke execute on function public.create_order(text, text, text, jsonb) from public, anon;
grant  execute on function public.create_order(text, text, text, jsonb) to authenticated;
