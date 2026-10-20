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
