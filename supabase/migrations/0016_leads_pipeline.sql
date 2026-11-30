-- ═══════════════════════════════════════════════════════════════════════════
-- 0016 · Leads como pipeline de vendas (Visão geral + Pipeline)
-- Idempotente. Correr no SQL Editor do Supabase DEPOIS da 0015.
-- Acrescenta valor, probabilidade e datas às leads, cria metas mensais e
-- passa as fases para Qualificação / Proposta / Negociação / Fecho / Ganho / Perdido.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) novos campos em leads ------------------------------------------------------
alter table public.leads add column if not exists valor          numeric(12,2) check (valor is null or valor >= 0);
alter table public.leads add column if not exists probabilidade  smallint check (probabilidade is null or probabilidade between 0 and 100);
alter table public.leads add column if not exists fecho_previsto date;
alter table public.leads add column if not exists responsavel    text;
alter table public.leads add column if not exists aberto_em      date default current_date;
alter table public.leads add column if not exists fechado_em     date;
alter table public.leads add column if not exists origem         text;
alter table public.leads add column if not exists origem_ref     text;

create unique index if not exists leads_origem_ref_uq on public.leads (origem_ref) where origem_ref is not null;
create index if not exists leads_fase_idx on public.leads (fase);
create index if not exists leads_fecho_idx on public.leads (fecho_previsto);

-- 2) metas mensais de vendas ----------------------------------------------------
create table if not exists public.metas_vendas (
  id        uuid primary key default gen_random_uuid(),
  mes       date not null unique check (mes = date_trunc('month', mes)::date),
  valor     numeric(12,2) not null check (valor >= 0),
  criado_em timestamptz not null default now()
);

alter table public.metas_vendas enable row level security;
drop policy if exists "metas_vendas_autorizados" on public.metas_vendas;
create policy "metas_vendas_autorizados" on public.metas_vendas
  for all to authenticated using (public.autorizado()) with check (public.autorizado());
revoke all on public.metas_vendas from anon;

-- 3) fases novas (a lista antiga sai; as leads são reencaminhadas abaixo) -------
insert into public.opcoes (lista, valor, ordem) values
  ('lead_fase','Qualificação',1),('lead_fase','Proposta',2),('lead_fase','Negociação',3),
  ('lead_fase','Fecho',4),('lead_fase','Ganho',5),('lead_fase','Perdido',6)
on conflict (lista, valor) do update set ordem = excluded.ordem;

insert into public.opcoes (lista, valor, ordem) values ('lead_estado','Ganho',5)
on conflict (lista, valor) do nothing;

-- 4) reencaminhar as leads existentes (só toca nas fases antigas; reexecutar não faz nada)
update public.leads set fase = 'Qualificação' where fase in ('Leads','Contacto / Qualificação');
update public.leads set fase = 'Proposta'     where fase = 'Reunião';
update public.leads set fase = 'Ganho', estado = 'Ganho', fechado_em = coalesce(fechado_em, ultimo_contacto, current_date)
  where fase = 'Onboarding';
update public.leads set fase = 'Perdido', fechado_em = coalesce(fechado_em, ultimo_contacto, current_date)
  where estado = 'Perdido' and (fase is distinct from 'Perdido');
update public.leads set fase = 'Qualificação' where fase is null and estado <> 'Perdido';

delete from public.opcoes where lista = 'lead_fase'
  and valor in ('Leads','Contacto / Qualificação','Reunião','Onboarding');
