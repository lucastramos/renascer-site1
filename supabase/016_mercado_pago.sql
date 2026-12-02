-- =====================================================================
-- 016 — Pagamento online pelo Mercado Pago (Pix, cartão de crédito e débito)
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Requer os arquivos 002 e 009 já executados. NÃO apaga nenhum dado.
--
-- • O cliente paga no próprio site; quem confirma é o Mercado Pago
--   (o servidor do site, em /api, grava o resultado — o navegador não consegue).
-- • Pedidos antigos com cartão/dinheiro "na entrega" continuam como estavam.
-- =====================================================================

-- Pedido pago (ou a pagar) online. Pedidos antigos ficam como "false".
alter table public.orders add column if not exists online_payment boolean not null default false;
alter table public.orders alter column online_payment set default true;

-- Dados do Mercado Pago (payment_reference já existe: guarda o nº do pagamento)
alter table public.orders add column if not exists mp_status        text;  -- approved, pending, rejected...
alter table public.orders add column if not exists mp_status_detail text;
alter table public.orders add column if not exists mp_updated_at    timestamptz;
alter table public.orders add column if not exists pix_qr_code      text;  -- Pix copia e cola
alter table public.orders add column if not exists pix_qr_base64    text;  -- imagem do QR Code
alter table public.orders add column if not exists pix_expires_at   timestamptz;

-- Trava de produção: vale para Pix e para todo pagamento online
-- (cartão/dinheiro na entrega, dos pedidos antigos, continuam liberados)
create or replace function public.guard_production_requires_payment()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('Em produção', 'Pronto', 'Enviado', 'Concluído')
     and new.status is distinct from old.status
     and new.payment_status <> 'pago'
     and (coalesce(new.payment_method, 'pix') = 'pix' or new.online_payment) then
    raise exception 'Confirme o pagamento antes de colocar o pedido em produção.';
  end if;
  return new;
end;
$$;

-- Cliente não cancela pedido com Pix gerado e ainda válido (pode estar pagando)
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
     and payment_status in ('pendente', 'recusado')
     and not (coalesce(mp_status, '') in ('pending', 'in_process', 'authorized')
              and coalesce(pix_expires_at, now() + interval '1 day') > now());
  if not found then
    raise exception 'Este pedido não pode mais ser cancelado. Fale conosco pelo WhatsApp.';
  end if;
end;
$$;

revoke execute on function public.cancel_order(uuid) from public, anon;
grant  execute on function public.cancel_order(uuid) to authenticated;
