-- =====================================================================
-- 010 — Endereços de entrega salvos na conta de cada cliente
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Não apaga nenhum dado.
--
-- Cada cliente vê, cria, edita e remove só os próprios endereços.
-- O proprietário pode ver os endereços de todos (para entregas).
-- O pedido continua guardando o endereço em texto (orders.delivery_address),
-- então mudar ou apagar um endereço depois não altera pedidos antigos.
-- =====================================================================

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
