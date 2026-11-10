-- =====================================================================
-- 008 — Cupons de desconto (parcerias com influenciadores)
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Requer os arquivos 003 e 004 já executados. Não apaga nenhum dado.
--
-- Regras:
--   • o cupom dá X% de desconto sobre o total do pedido (inclusive itens sob
--     orçamento, quando você definir o valor deles);
--   • não acumula com o preço de revendedor (revendedor aprovado não usa cupom);
--   • só cupons ATIVOS e dentro da validade (se tiver) são aceitos;
--   • a lista de cupons é visível só para o proprietário.
-- =====================================================================

create table if not exists public.coupons (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z0-9_-]{3,30}$'),
  percent     numeric(5,2) not null check (percent > 0 and percent <= 90),
  partner     text,                       -- influenciador / parceiro
  active      boolean not null default true,
  expires_on  date,                       -- vazio = sem validade
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists coupons_updated_at on public.coupons;
create trigger coupons_updated_at before update on public.coupons
  for each row execute function public.set_updated_at();

alter table public.coupons enable row level security;

drop policy if exists coupons_admin_all on public.coupons;
create policy coupons_admin_all on public.coupons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.coupons to authenticated;

-- Pedido guarda o cupom usado (fica registrado mesmo se o cupom mudar depois)
alter table public.orders add column if not exists coupon_code     text;
alter table public.orders add column if not exists coupon_percent  numeric(5,2) not null default 0;
alter table public.orders add column if not exists discount_amount numeric(12,2) not null default 0;

create index if not exists orders_coupon_idx on public.orders (coupon_code) where coupon_code is not null;

-- Total do pedido = soma dos itens − desconto do cupom
create or replace function public.recalc_order_total(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sum numeric;
  v_pct numeric;
  v_total numeric;
begin
  select coalesce(sum(subtotal), 0) into v_sum from public.order_items where order_id = p_order_id;
  select coalesce(coupon_percent, 0) into v_pct from public.orders where id = p_order_id;
  v_total := round(v_sum * (1 - coalesce(v_pct, 0) / 100), 2);

  update public.orders o
     set total = v_total,
         discount_amount = v_sum - v_total,
         has_pending_quote = exists (select 1 from public.order_items where order_id = p_order_id and subtotal is null)
   where o.id = p_order_id;
end;
$$;

revoke execute on function public.recalc_order_total(uuid) from public, anon, authenticated;

-- Valida um cupom para quem está logado (usado no carrinho e no create_order)
create or replace function public.coupon_lookup(p_code text)
returns table (code text, percent numeric)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_row  public.coupons%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Faça login para usar um cupom.';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and reseller_status = 'aprovado') then
    raise exception 'Cupons não são cumulativos com o preço de revendedor.';
  end if;

  select * into v_row from public.coupons c where c.code = v_code;
  if not found or not v_row.active then
    raise exception 'Cupom inválido ou inativo.';
  end if;
  if v_row.expires_on is not null and v_row.expires_on < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Este cupom expirou.';
  end if;

  return query select v_row.code, v_row.percent;
end;
$$;

revoke execute on function public.coupon_lookup(text) from public, anon;
grant  execute on function public.coupon_lookup(text) to authenticated;

-- Criação do pedido agora aceita cupom (p_coupon é opcional)
drop function if exists public.create_order(text, text, text, jsonb);

create or replace function public.create_order(
  p_delivery_method  text,
  p_delivery_address text,
  p_notes            text,
  p_items            jsonb,
  p_coupon           text default null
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
  v_coupon   text;
  v_cpct     numeric := 0;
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

  -- Cupom (valida de novo aqui: o que vale é o banco, não o navegador)
  if nullif(trim(coalesce(p_coupon, '')), '') is not null then
    select c.code, c.percent into v_coupon, v_cpct from public.coupon_lookup(p_coupon) c;
  end if;

  insert into public.orders (customer_id, delivery_method, delivery_address, notes, discount_percent, reseller_order,
                             coupon_code, coupon_percent)
  values (v_uid, p_delivery_method,
          case when p_delivery_method = 'entrega' then nullif(trim(p_delivery_address), '') end,
          nullif(trim(p_notes), ''),
          v_discount,
          v_reseller,
          v_coupon,
          coalesce(v_cpct, 0))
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

revoke execute on function public.create_order(text, text, text, jsonb, text) from public, anon;
grant  execute on function public.create_order(text, text, text, jsonb, text) to authenticated;
