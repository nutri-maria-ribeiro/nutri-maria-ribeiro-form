-- Nutri Maria Ribeiro — schema do Supabase
-- Como usar: no painel do Supabase, SQL Editor > New query, cole este arquivo
-- inteiro e clique em Run. Rode apenas uma vez.

create extension if not exists "pgcrypto";

-- Leads: um registro por sessão (session_id). Salvamento progressivo:
-- o lead é criado como "parcial" ao avançar da pergunta de WhatsApp (Q2)
-- e atualizado a cada etapa seguinte, sem duplicar.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  session_id text unique not null,
  nome text,
  whatsapp text,
  objetivos text[] default '{}',
  desafios text[] default '{}',
  disposta_investir text,
  status text not null default 'parcial' check (status in ('parcial', 'completo')),
  lead_status text check (lead_status in ('preparado', 'nao_preparado')),
  last_step text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  fbclid text,
  fbp text,
  fbc text,
  referrer text,
  whatsapp_clicked boolean not null default false,
  -- Fase 1 — venda no WhatsApp (marcada manualmente no dashboard):
  -- sale_status null = ainda não vendeu; 'vendido' = pacote fechado.
  -- sale_event_id é o event_id do Purchase enviado à Meta (deduplicação).
  -- sale_capi_sent diz se a Meta recebeu o evento (false = reenviar).
  sale_status text check (sale_status in ('vendido')),
  sale_plan text check (sale_plan in ('trimestral', 'semestral', 'anual', 'avulso')),
  sale_value numeric(10,2),
  sold_at timestamptz,
  sale_event_id text,
  sale_capi_sent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Eventos do funil: uma linha por evento (ViewContent, FormStep, Lead, etc.)
-- Permite contar visitas e abandono por etapa, por session_id distinta.
create table if not exists public.form_events (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  event_name text not null,
  step text,
  created_at timestamptz not null default now()
);

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_status_idx on public.leads (status);
create index if not exists leads_lead_status_idx on public.leads (lead_status);
create index if not exists form_events_session_idx on public.form_events (session_id);
create index if not exists form_events_name_idx on public.form_events (event_name, created_at desc);

-- Atualiza updated_at automaticamente
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists leads_set_updated_at on public.leads;
create trigger leads_set_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- RLS: habilitado. Políticas para o MVP (anon key):
-- a API do site insere/atualiza leads e eventos; o dashboard lê via API
-- do Next.js (que confere DASHBOARD_PASSWORD antes de devolver os dados).
-- Para endurecer depois, troque estas políticas por service_role na API.
alter table public.leads enable row level security;
alter table public.form_events enable row level security;

drop policy if exists "anon insert leads" on public.leads;
create policy "anon insert leads" on public.leads
  for insert to anon with check (true);

drop policy if exists "anon update leads" on public.leads;
create policy "anon update leads" on public.leads
  for update to anon using (true) with check (true);

drop policy if exists "anon select leads" on public.leads;
create policy "anon select leads" on public.leads
  for select to anon using (true);

drop policy if exists "anon insert events" on public.form_events;
create policy "anon insert events" on public.form_events
  for insert to anon with check (true);

drop policy if exists "anon select events" on public.form_events;
create policy "anon select events" on public.form_events
  for select to anon using (true);
