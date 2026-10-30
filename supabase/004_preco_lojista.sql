-- =====================================================================
-- 004 — Preço por m² separado para lojistas
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Requer o 003_lojistas.sql já executado. Não apaga nenhum dado.
--
-- Regra de preço para LOJISTA APROVADO:
--   • se o produto tem "preço lojista/m²" → paga esse preço;
--   • se não tem → paga o preço comum menos o % de desconto do lojista.
-- Clientes comuns sempre pagam o preço comum.
-- =====================================================================

alter table public.products
  add column if not exists reseller_price_per_m2 numeric(10,2);

alter table public.products drop constraint if exists products_reseller_price_check;
alter table public.products add constraint products_reseller_price_check
  check (reseller_price_per_m2 is null or reseller_price_per_m2 >= 0);

-- Marca o pedido como "de lojista" (fica registrado mesmo se o cadastro mudar depois)
alter table public.orders add column if not exists reseller_order boolean not null default false;

-- Aprovação de lojista: o % de desconto passa a ser opcional (0 a 90),
-- já que agora existe a tabela de preços de lojista por produto.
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
  if p_approve and (p_discount is null or p_discount < 0 or p_discount > 90) then
    raise exception 'Informe um desconto entre 0%% e 90%%.';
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

revoke execute on function public.review_reseller(uuid, boolean, numeric) from public, anon;
grant  execute on function public.review_reseller(uuid, boolean, numeric) to authenticated;

-- Criação do pedido com preço de lojista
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
  v_reseller boolean := false;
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

  select reseller_status = 'aprovado', coalesce(reseller_discount, 0)
    into v_reseller, v_discount
    from public.profiles where id = v_uid;
  v_reseller := coalesce(v_reseller, false);
  if not v_reseller then
    v_discount := 0;
  end if;

  insert into public.orders (customer_id, delivery_method, delivery_address, notes, discount_percent, reseller_order)
  values (v_uid, p_delivery_method,
          case when p_delivery_method = 'entrega' then nullif(trim(p_delivery_address), '') end,
          nullif(trim(p_notes), ''),
          v_discount,
          v_reseller)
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
      if v_reseller and v_product.reseller_price_per_m2 is not null then
        v_unit := v_product.reseller_price_per_m2;
      else
        v_unit := round(v_product.price_per_m2 * (1 - v_discount / 100), 2);
      end if;
      v_sub := round(v_w * v_h * v_unit * v_qty, 2);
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
