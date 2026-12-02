-- =====================================================================
-- Gráfica & Impressão 3D — Schema completo do Supabase
-- Execute inteiro no SQL Editor do Supabase. Pode ser reexecutado.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- TABELAS
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  phone       text,
  role        text not null default 'cliente' check (role in ('cliente', 'admin')),
  created_at  timestamptz not null default now()
);

create table if not exists public.products (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  category      text not null check (category in ('banner', 'adesivo', 'impressao_3d')),
  description   text,
  pricing_type  text not null default 'm2' check (pricing_type in ('m2', 'orcamento')),
  price_per_m2  numeric(10,2) check (price_per_m2 is null or price_per_m2 >= 0),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.orders (
  id                 uuid primary key default gen_random_uuid(),
  code               bigint generated always as identity (start with 1001) unique,
  customer_id        uuid not null references public.profiles(id) on delete restrict,
  status             text not null default 'Recebido' check (status in (
                       'Recebido', 'Em análise', 'Aguardando pagamento', 'Em produção',
                       'Pronto', 'Enviado', 'Concluído', 'Cancelado')),
  delivery_method    text not null check (delivery_method in ('entrega', 'retirada')),
  delivery_address   text,
  notes              text,
  total              numeric(12,2) not null default 0,
  has_pending_quote  boolean not null default false,
  -- Preparação para pagamento online (ainda não implementado)
  payment_status     text not null default 'pendente' check (payment_status in ('pendente', 'pago', 'reembolsado')),
  payment_method     text,
  payment_reference  text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists orders_customer_idx on public.orders (customer_id);
create index if not exists orders_created_idx  on public.orders (created_at desc);
create index if not exists orders_status_idx   on public.orders (status);

create table if not exists public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  product_id    uuid references public.products(id) on delete set null,
  product_name  text not null,          -- cópia do nome no momento do pedido
  category      text not null,
  width_m       numeric(8,3),
  height_m      numeric(8,3),
  area_m2       numeric(10,4),
  quantity      integer not null check (quantity > 0),
  unit_price    numeric(10,2),          -- preço por m² no momento do pedido (null = sob orçamento)
  subtotal      numeric(12,2),          -- null = aguardando orçamento
  notes         text,
  file_path     text,
  file_name     text,
  created_at    timestamptz not null default now()
);

create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders(id) on delete cascade,
  status      text not null,
  changed_by  uuid references auth.users(id) on delete set null,
  changed_at  timestamptz not null default now()
);

create index if not exists order_status_history_order_idx on public.order_status_history (order_id);

-- ---------------------------------------------------------------------
-- FUNÇÕES AUXILIARES
-- ---------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- Cria o profile automaticamente ao cadastrar usuário
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'phone')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Registra data/hora de cada mudança de status
create or replace function public.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_history (order_id, status, changed_by)
    values (new.id, new.status, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists orders_status_log on public.orders;
create trigger orders_status_log after insert or update of status on public.orders
  for each row execute function public.log_order_status();

-- Recalcula o total do pedido sempre que um item muda
create or replace function public.recalc_order_total(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.orders o
     set total = coalesce((select sum(subtotal) from public.order_items where order_id = p_order_id), 0),
         has_pending_quote = exists (select 1 from public.order_items where order_id = p_order_id and subtotal is null)
   where o.id = p_order_id;
end;
$$;

create or replace function public.order_items_recalc()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalc_order_total(coalesce(new.order_id, old.order_id));
  return null;
end;
$$;

drop trigger if exists order_items_recalc on public.order_items;
create trigger order_items_recalc after insert or update or delete on public.order_items
  for each row execute function public.order_items_recalc();

-- ---------------------------------------------------------------------
-- RPC: criar pedido (preços calculados no servidor, não no navegador)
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

  insert into public.orders (customer_id, delivery_method, delivery_address, notes)
  values (v_uid, p_delivery_method,
          case when p_delivery_method = 'entrega' then nullif(trim(p_delivery_address), '') end,
          nullif(trim(p_notes), ''))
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
      v_unit := v_product.price_per_m2;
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

-- Cliente pode cancelar o próprio pedido enquanto estiver "Recebido"
create or replace function public.cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.orders
     set status = 'Cancelado'
   where id = p_order_id and customer_id = auth.uid() and status = 'Recebido';
  if not found then
    raise exception 'Este pedido não pode mais ser cancelado.';
  end if;
end;
$$;

revoke execute on function public.create_order(text, text, text, jsonb) from public, anon;
grant  execute on function public.create_order(text, text, text, jsonb) to authenticated;
revoke execute on function public.cancel_order(uuid) from public, anon;
grant  execute on function public.cancel_order(uuid) to authenticated;
revoke execute on function public.recalc_order_total(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles             enable row level security;
alter table public.products             enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.order_status_history enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Pelo app, ninguém altera o próprio "role": só nome e telefone.
revoke update on public.profiles from anon, authenticated;
grant  update (full_name, phone) on public.profiles to authenticated;

drop policy if exists products_select on public.products;
create policy products_select on public.products for select
  using (active or public.is_admin());

drop policy if exists products_insert on public.products;
create policy products_insert on public.products for insert
  with check (public.is_admin());

drop policy if exists products_update on public.products;
create policy products_update on public.products for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders for select
  using (customer_id = auth.uid() or public.is_admin());

drop policy if exists orders_update on public.orders;
create policy orders_update on public.orders for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists order_items_select on public.order_items;
create policy order_items_select on public.order_items for select
  using (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())
  );

drop policy if exists order_items_update on public.order_items;
create policy order_items_update on public.order_items for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists history_select on public.order_status_history;
create policy history_select on public.order_status_history for select
  using (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())
  );

-- ---------------------------------------------------------------------
-- STORAGE: bucket privado para artes (pasta = id do usuário)
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('artes', 'artes', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists artes_insert_own on storage.objects;
create policy artes_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'artes' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists artes_select_own_or_admin on storage.objects;
create policy artes_select_own_or_admin on storage.objects for select to authenticated
  using (bucket_id = 'artes' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

drop policy if exists artes_delete_own on storage.objects;
create policy artes_delete_own on storage.objects for delete to authenticated
  using (
    bucket_id = 'artes'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.order_items i where i.file_path = name)
  );

-- ---------------------------------------------------------------------
-- PRODUTOS INICIAIS (somente se a tabela estiver vazia)
-- ---------------------------------------------------------------------

insert into public.products (name, category, description, pricing_type, price_per_m2)
select * from (values
  ('Banner',       'banner',       'Banner impresso sob medida. Informe largura e altura em metros.',                    'm2',        60.00::numeric),
  ('Adesivo',      'adesivo',      'Adesivo impresso sob medida. Informe largura e altura em metros.',                   'm2',        50.00::numeric),
  ('Impressão 3D', 'impressao_3d', 'Envie seu modelo (STL) e descreva o que precisa. O valor é definido após análise.', 'orcamento', null::numeric)
) as v(name, category, description, pricing_type, price_per_m2)
where not exists (select 1 from public.products);

-- ---------------------------------------------------------------------
-- PRIMEIRO ADMIN: cadastre-se pelo site e depois rode (troque o e-mail):
-- update public.profiles set role = 'admin' where email = 'seu-email@exemplo.com';
-- ---------------------------------------------------------------------


-- =====================================================================
-- 002 — Comprovante de pagamento + trava de produção
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Não apaga nenhum dado.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Novas colunas no pedido
-- ---------------------------------------------------------------------
alter table public.orders
  add column if not exists payment_proof_path        text,
  add column if not exists payment_proof_name        text,
  add column if not exists payment_proof_uploaded_at timestamptz,
  add column if not exists payment_reviewed_at       timestamptz,
  add column if not exists payment_reviewed_by       uuid references auth.users(id) on delete set null,
  add column if not exists payment_note              text;

-- Novos estados de pagamento:
--   pendente     → aguardando o cliente pagar / enviar comprovante
--   em_analise   → comprovante enviado, aguardando conferência do proprietário
--   pago         → pagamento confirmado pelo proprietário
--   recusado     → comprovante recusado (cliente pode enviar outro)
--   reembolsado  → valor devolvido
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('pendente', 'em_analise', 'pago', 'recusado', 'reembolsado'));

create index if not exists orders_payment_status_idx on public.orders (payment_status);

-- ---------------------------------------------------------------------
-- 2. Trava: pedido só entra em produção com pagamento confirmado
-- ---------------------------------------------------------------------
create or replace function public.guard_production_requires_payment()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('Em produção', 'Pronto', 'Enviado', 'Concluído')
     and new.status is distinct from old.status
     and new.payment_status <> 'pago' then
    raise exception 'Confirme o pagamento antes de colocar o pedido em produção.';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_payment_guard on public.orders;
create trigger orders_payment_guard before update on public.orders
  for each row execute function public.guard_production_requires_payment();

-- ---------------------------------------------------------------------
-- 3. Cliente envia o comprovante
-- ---------------------------------------------------------------------
create or replace function public.submit_payment_proof(p_order_id uuid, p_path text, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_order public.orders%rowtype;
begin
  if v_uid is null then
    raise exception 'Faça login para enviar o comprovante.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.customer_id <> v_uid then
    raise exception 'Pedido não encontrado.';
  end if;
  if v_order.status = 'Cancelado' then
    raise exception 'Este pedido foi cancelado.';
  end if;
  if v_order.has_pending_quote then
    raise exception 'Aguarde o orçamento dos itens antes de pagar.';
  end if;
  if v_order.payment_status not in ('pendente', 'recusado') then
    raise exception 'O comprovante deste pedido já foi enviado.';
  end if;

  -- O arquivo precisa estar no bucket de comprovantes, na pasta do próprio cliente
  if p_path is null or split_part(p_path, '/', 1) <> v_uid::text
     or not exists (select 1 from storage.objects where bucket_id = 'comprovantes' and name = p_path) then
    raise exception 'Arquivo do comprovante inválido. Envie novamente.';
  end if;

  update public.orders
     set payment_proof_path        = p_path,
         payment_proof_name        = left(coalesce(nullif(trim(p_name), ''), 'comprovante'), 200),
         payment_proof_uploaded_at = now(),
         payment_status            = 'em_analise',
         payment_method            = coalesce(payment_method, 'pix'),
         payment_note              = null
   where id = p_order_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Proprietário confere o pagamento
--    p_action: 'aprovar' | 'recusar' | 'reabrir'
-- ---------------------------------------------------------------------
create or replace function public.review_payment(p_order_id uuid, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito ao proprietário.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido não encontrado.';
  end if;

  if p_action = 'aprovar' then
    if v_order.has_pending_quote then
      raise exception 'Defina o valor dos itens sob orçamento antes de confirmar o pagamento.';
    end if;
    update public.orders
       set payment_status      = 'pago',
           payment_method      = coalesce(payment_method, 'pix'),
           payment_reviewed_at = now(),
           payment_reviewed_by = auth.uid(),
           payment_note        = nullif(trim(p_note), '')
     where id = p_order_id;

  elsif p_action = 'recusar' then
    if coalesce(trim(p_note), '') = '' then
      raise exception 'Informe o motivo da recusa para o cliente.';
    end if;
    update public.orders
       set payment_status      = 'recusado',
           payment_reviewed_at = now(),
           payment_reviewed_by = auth.uid(),
           payment_note        = trim(p_note)
     where id = p_order_id;

  elsif p_action = 'reabrir' then
    if v_order.status in ('Em produção', 'Pronto', 'Enviado', 'Concluído') then
      raise exception 'Volte o status do pedido antes de desfazer a confirmação do pagamento.';
    end if;
    update public.orders
       set payment_status      = case when payment_proof_path is null then 'pendente' else 'em_analise' end,
           payment_reviewed_at = null,
           payment_reviewed_by = null,
           payment_note        = null
     where id = p_order_id;

  else
    raise exception 'Ação inválida.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Cliente não cancela pedido já pago ou com comprovante em análise
-- ---------------------------------------------------------------------
create or replace function public.cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.orders
     set status = 'Cancelado'
   where id = p_order_id
     and customer_id = auth.uid()
     and status = 'Recebido'
     and payment_status in ('pendente', 'recusado');
  if not found then
    raise exception 'Este pedido não pode mais ser cancelado. Fale conosco pelo WhatsApp.';
  end if;
end;
$$;

revoke execute on function public.submit_payment_proof(uuid, text, text) from public, anon;
grant  execute on function public.submit_payment_proof(uuid, text, text) to authenticated;
revoke execute on function public.review_payment(uuid, text, text) from public, anon;
grant  execute on function public.review_payment(uuid, text, text) to authenticated;
revoke execute on function public.cancel_order(uuid) from public, anon;
grant  execute on function public.cancel_order(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Bucket privado para comprovantes (PDF, PNG, JPG — até 10 MB)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Cliente envia só para a própria pasta; não pode apagar nem trocar depois de enviado
drop policy if exists comprovantes_insert_own on storage.objects;
create policy comprovantes_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = auth.uid()::text);

-- Dono do arquivo e proprietário podem visualizar
drop policy if exists comprovantes_select_own_or_admin on storage.objects;
create policy comprovantes_select_own_or_admin on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));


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



create table if not exists public.catalog_items (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) >= 2),
  description text,
  -- Preço de referência ("a partir de"). Vazio = "sob consulta".
  price_from  numeric(10,2) check (price_from is null or price_from >= 0),
  -- Caminhos das fotos no bucket "catalogo"; a primeira é a capa.
  images      text[] not null default '{}',
  active      boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists catalog_items_order_idx on public.catalog_items (active, sort_order, created_at desc);

drop trigger if exists catalog_items_updated_at on public.catalog_items;
create trigger catalog_items_updated_at before update on public.catalog_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Segurança: qualquer visitante vê as peças ativas; só o proprietário altera
-- ---------------------------------------------------------------------
alter table public.catalog_items enable row level security;

drop policy if exists catalog_select on public.catalog_items;
create policy catalog_select on public.catalog_items for select
  using (active or public.is_admin());

drop policy if exists catalog_insert on public.catalog_items;
create policy catalog_insert on public.catalog_items for insert
  with check (public.is_admin());

drop policy if exists catalog_update on public.catalog_items;
create policy catalog_update on public.catalog_items for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists catalog_delete on public.catalog_items;
create policy catalog_delete on public.catalog_items for delete
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- Fotos: bucket PÚBLICO (são fotos de vitrine), só o proprietário envia/apaga
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalogo', 'catalogo', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists catalogo_admin_insert on storage.objects;
create policy catalogo_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'catalogo' and public.is_admin());

drop policy if exists catalogo_admin_update on storage.objects;
create policy catalogo_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'catalogo' and public.is_admin());

drop policy if exists catalogo_admin_delete on storage.objects;
create policy catalogo_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'catalogo' and public.is_admin());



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


alter table public.orders add column if not exists change_for numeric(10,2);

update public.orders set payment_method = 'pix' where payment_method is null;
alter table public.orders alter column payment_method set default 'pix';

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('pix', 'cartao_credito', 'cartao_debito', 'dinheiro'));

-- Trava de produção: só para Pix (cartão/dinheiro são pagos na retirada/entrega)
create or replace function public.guard_production_requires_payment()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('Em produção', 'Pronto', 'Enviado', 'Concluído')
     and new.status is distinct from old.status
     and new.payment_status <> 'pago'
     and coalesce(new.payment_method, 'pix') = 'pix' then
    raise exception 'Confirme o pagamento antes de colocar o pedido em produção.';
  end if;
  return new;
end;
$$;

-- Cliente que escolheu cartão/dinheiro mas preferiu mandar comprovante de Pix
create or replace function public.submit_payment_proof(p_order_id uuid, p_path text, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_order public.orders%rowtype;
begin
  if v_uid is null then
    raise exception 'Faça login para enviar o comprovante.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.customer_id <> v_uid then
    raise exception 'Pedido não encontrado.';
  end if;
  if v_order.status = 'Cancelado' then
    raise exception 'Este pedido foi cancelado.';
  end if;
  if v_order.has_pending_quote then
    raise exception 'Aguarde o orçamento dos itens antes de pagar.';
  end if;
  if v_order.payment_status not in ('pendente', 'recusado') then
    raise exception 'O comprovante deste pedido já foi enviado.';
  end if;

  -- O arquivo precisa estar no bucket de comprovantes, na pasta do próprio cliente
  if p_path is null or split_part(p_path, '/', 1) <> v_uid::text
     or not exists (select 1 from storage.objects where bucket_id = 'comprovantes' and name = p_path) then
    raise exception 'Arquivo do comprovante inválido. Envie novamente.';
  end if;

  update public.orders
     set payment_proof_path        = p_path,
         payment_proof_name        = left(coalesce(nullif(trim(p_name), ''), 'comprovante'), 200),
         payment_proof_uploaded_at = now(),
         payment_status            = 'em_analise',
         payment_method            = 'pix',  -- enviou comprovante: pagou por Pix
         payment_note              = null
   where id = p_order_id;
end;
$$;


-- Criação do pedido com a forma de pagamento
drop function if exists public.create_order(text, text, text, jsonb, text);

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

revoke execute on function public.create_order(text, text, text, jsonb, text, text, numeric) from public, anon;
grant  execute on function public.create_order(text, text, text, jsonb, text, text, numeric) to authenticated;


create table if not exists public.customer_addresses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  label        text check (label is null or length(label) <= 40),          -- ex.: Casa, Loja
  cep          text not null check (cep ~ '^[0-9]{8}$'),
  street       text not null check (length(trim(street)) between 2 and 150),  -- logradouro
  number       text not null check (length(trim(number)) between 1 and 20),
  district     text not null check (length(trim(district)) between 2 and 80), -- bairro
  city         text not null check (length(trim(city)) between 2 and 80),
  state        char(2) not null check (state in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  complement   text check (complement is null or length(complement) <= 120),
  is_default   boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists customer_addresses_user_idx on public.customer_addresses (user_id, is_default desc, created_at);
-- No máximo um endereço principal por cliente
create unique index if not exists customer_addresses_one_default on public.customer_addresses (user_id) where is_default;

drop trigger if exists customer_addresses_updated_at on public.customer_addresses;
create trigger customer_addresses_updated_at before update on public.customer_addresses
  for each row execute function public.set_updated_at();

-- Regras: limite de 10 endereços; o primeiro vira principal; ao marcar um
-- como principal, os outros deixam de ser.
create or replace function public.customer_addresses_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.customer_addresses where user_id = new.user_id) >= 10 then
      raise exception 'Você pode salvar até 10 endereços. Remova um para cadastrar outro.';
    end if;
    if not exists (select 1 from public.customer_addresses where user_id = new.user_id) then
      new.is_default := true;
    end if;
  end if;
  if new.is_default then
    update public.customer_addresses
       set is_default = false
     where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end;
$$;

drop trigger if exists customer_addresses_rules on public.customer_addresses;
create trigger customer_addresses_rules before insert or update on public.customer_addresses
  for each row execute function public.customer_addresses_rules();

-- Se apagar o principal, o mais antigo que sobrou vira principal
create or replace function public.customer_addresses_after_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.is_default then
    update public.customer_addresses
       set is_default = true
     where id = (select id from public.customer_addresses where user_id = old.user_id order by created_at limit 1);
  end if;
  return old;
end;
$$;

drop trigger if exists customer_addresses_after_delete on public.customer_addresses;
create trigger customer_addresses_after_delete after delete on public.customer_addresses
  for each row execute function public.customer_addresses_after_delete();

alter table public.customer_addresses enable row level security;

drop policy if exists addresses_select on public.customer_addresses;
create policy addresses_select on public.customer_addresses for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists addresses_insert on public.customer_addresses;
create policy addresses_insert on public.customer_addresses for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists addresses_update on public.customer_addresses;
create policy addresses_update on public.customer_addresses for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists addresses_delete on public.customer_addresses;
create policy addresses_delete on public.customer_addresses for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.customer_addresses to authenticated;

-- ===== 011_imagens_do_site.sql =====
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "site_settings leitura publica" on public.site_settings;
create policy "site_settings leitura publica" on public.site_settings
  for select using (true);

drop policy if exists "site_settings admin grava" on public.site_settings;
create policy "site_settings admin grava" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

-- Fotos enviadas pelo proprietário ficam no bucket público "catalogo", pasta site/
-- (as regras de gravação do 005 já permitem só o proprietário).
