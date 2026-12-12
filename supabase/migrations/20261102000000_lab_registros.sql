-- Prototype "Registro de turno" (private lab of essmor.com): manual shift records for the fictional ESS plant.
-- Each row belongs to the signed-in user; Row Level Security keeps every row private to its owner.
create table if not exists public.lab_registros (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fecha date not null default current_date,
  turno text not null check (turno in ('A', 'B', 'C')),
  maquina text not null check (char_length(maquina) between 1 and 60),
  produccion_kg numeric(10, 1) not null check (produccion_kg >= 0),
  merma_kg numeric(10, 1) not null default 0 check (merma_kg >= 0),
  detencion_min integer not null default 0 check (detencion_min between 0 and 1440),
  causa text check (char_length(causa) <= 60),
  observacion text check (char_length(observacion) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists lab_registros_owner_fecha_idx on public.lab_registros (owner, fecha desc);

alter table public.lab_registros enable row level security;

create policy "Owner reads own rows" on public.lab_registros
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owner inserts own rows" on public.lab_registros
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owner updates own rows" on public.lab_registros
  for update to authenticated using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "Owner deletes own rows" on public.lab_registros
  for delete to authenticated using ((select auth.uid()) = owner);

revoke all on public.lab_registros from anon;
grant select, insert, update, delete on public.lab_registros to authenticated;
