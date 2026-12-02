-- =====================================================================
-- 011 — Peças do Catálogo 3D compradas direto pelo carrinho
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Requer os arquivos 005, 006, 008 e 009 já executados. Não apaga nenhum dado.
--
-- Regras:
--   • peça com "Valor" preenchido pode ir para o carrinho; o preço é o Valor × quantidade;
--   • revendedor aprovado paga pela faixa de quantidade (Preço de revendedor), se a
--     peça tiver faixas; senão paga o Valor normal;
--   • peça sem Valor ("Sob consulta") continua só por orçamento;
--   • o cupom de desconto vale para o pedido inteiro, incluindo as peças;
--   • o preço é sempre calculado aqui no banco (o navegador só mostra uma prévia).
-- =====================================================================

alter table public.order_items
  add column if not exists catalog_item_id uuid references public.catalog_items(id) on delete set null;

drop function if exists public.create_order(text, text, text, jsonb, text, text, numeric);

create or replace function public.create_order(
  p_delivery_method  text,
  p_delivery_address text,
  p_notes            text,
  p_items            jsonb,
  p_coupon           text default null,
  p_payment_method   text default 'pix',
  p_change_for       numeric default null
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
  v_catalog  public.catalog_items%rowtype;
  v_w        numeric;
  v_h        numeric;
  v_qty      integer;
  v_area     numeric;
  v_unit     numeric;
  v_sub      numeric;
  v_path     text;
  v_reseller boolean := false;
  v_discount numeric := 0;
  v_coupon   text;
  v_cpct     numeric := 0;
  v_method   text := coalesce(nullif(trim(p_payment_method), ''), 'pix');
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

  if v_method not in ('pix', 'cartao_credito', 'cartao_debito', 'dinheiro') then
    raise exception 'Forma de pagamento inválida.';
  end if;
  if p_change_for is not null and (v_method <> 'dinheiro' or p_change_for < 0) then
    raise exception 'Troco só vale para pagamento em dinheiro.';
  end if;

  -- Cupom (valida de novo aqui: o que vale é o banco, não o navegador)
  if nullif(trim(coalesce(p_coupon, '')), '') is not null then
    select c.code, c.percent into v_coupon, v_cpct from public.coupon_lookup(p_coupon) c;
  end if;

  insert into public.orders (customer_id, delivery_method, delivery_address, notes, discount_percent, reseller_order,
                             coupon_code, coupon_percent, payment_method, change_for)
  values (v_uid, p_delivery_method,
          case when p_delivery_method = 'entrega' then nullif(trim(p_delivery_address), '') end,
          nullif(trim(p_notes), ''),
          v_discount,
          v_reseller,
          v_coupon,
          coalesce(v_cpct, 0),
          v_method,
          case when v_method = 'dinheiro' then round(p_change_for, 2) end)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    if v_qty < 1 or v_qty > 10000 then
      raise exception 'Quantidade inválida.';
    end if;

    -- ------------------------------------------------ peça do Catálogo 3D
    if nullif(v_item ->> 'catalog_item_id', '') is not null then
      select * into v_catalog from public.catalog_items
       where id = (v_item ->> 'catalog_item_id')::uuid and active;
      if not found then
        raise exception 'Uma das peças do catálogo não está mais disponível.';
      end if;
      if v_catalog.price_from is null then
        raise exception 'A peça "%" é sob consulta. Peça um orçamento.', v_catalog.name;
      end if;

      v_unit := null;
      if v_reseller then
        select rp.unit_price into v_unit
          from public.catalog_reseller_prices rp
         where rp.item_id = v_catalog.id and rp.min_qty <= v_qty
         order by rp.min_qty desc
         limit 1;
      end if;
      v_unit := coalesce(v_unit, v_catalog.price_from);
      v_sub  := round(v_unit * v_qty, 2);

      insert into public.order_items
        (order_id, product_id, catalog_item_id, product_name, category, width_m, height_m, area_m2,
         quantity, unit_price, subtotal, notes, file_path, file_name)
      values
        (v_order_id, null, v_catalog.id, v_catalog.name, 'impressao_3d', null, null, null,
         v_qty, v_unit, v_sub, nullif(trim(v_item ->> 'notes'), ''), null, null);
      continue;
    end if;

    -- ------------------------------------------------ produto (banner, adesivo, 3D sob orçamento)
    select * into v_product from public.products
     where id = (v_item ->> 'product_id')::uuid and active;
    if not found then
      raise exception 'Um dos produtos do carrinho não está mais disponível.';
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

revoke execute on function public.create_order(text, text, text, jsonb, text, text, numeric) from public, anon;
grant  execute on function public.create_order(text, text, text, jsonb, text, text, numeric) to authenticated;
