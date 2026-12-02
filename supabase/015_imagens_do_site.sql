-- 015: Imagens do site (escolhidas pelo proprietário em Painel → Imagens do site)
-- Guarda configurações simples do site. Hoje: as imagens do "Índice de produtos" da página inicial.
-- Rode no Supabase → SQL Editor (copie o arquivo inteiro e clique em Run).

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
