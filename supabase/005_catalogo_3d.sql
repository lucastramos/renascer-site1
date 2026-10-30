-- =====================================================================
-- 005 — Catálogo de peças 3D (vitrine com fotos)
-- Rode este arquivo UMA vez no SQL Editor do Supabase (pode repetir sem problema).
-- Não apaga nenhum dado.
-- =====================================================================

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
