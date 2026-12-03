-- =====================================================================
-- 017 — Garante as colunas de pagamento da tabela de pedidos
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- NÃO apaga nenhum dado.
--
-- O banco estava sem a coluna payment_note (do arquivo 002), e o Mercado Pago
-- não conseguia marcar o pedido como pago. Este arquivo cria o que faltar.
-- =====================================================================

alter table public.orders
  add column if not exists payment_proof_path        text,
  add column if not exists payment_proof_name        text,
  add column if not exists payment_proof_uploaded_at timestamptz,
  add column if not exists payment_reviewed_at       timestamptz,
  add column if not exists payment_reviewed_by       uuid references auth.users(id) on delete set null,
  add column if not exists payment_note              text,
  add column if not exists payment_reference         text,
  add column if not exists online_payment            boolean not null default false,
  add column if not exists mp_status                 text,
  add column if not exists mp_status_detail          text,
  add column if not exists mp_updated_at             timestamptz,
  add column if not exists pix_qr_code               text,
  add column if not exists pix_qr_base64             text,
  add column if not exists pix_expires_at            timestamptz;

alter table public.orders alter column online_payment set default true;

-- Faz a API do Supabase enxergar as colunas novas na hora
notify pgrst, 'reload schema';
