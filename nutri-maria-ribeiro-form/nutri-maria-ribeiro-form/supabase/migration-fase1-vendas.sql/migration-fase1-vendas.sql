-- Fase 1 — Fechar o ciclo: venda no WhatsApp de volta para o Meta
-- Como usar: no painel do Supabase, SQL Editor > New query, cole este
-- arquivo inteiro e clique em Run. Rode ANTES de subir o código novo para
-- a Vercel — o /api/leads passa a enviar fbp/fbc e o dashboard passa a
-- gravar a venda; sem estas colunas, o Supabase rejeita o upsert.
-- Idempotente: pode rodar mais de uma vez sem erro.

alter table public.leads add column if not exists fbp text;
alter table public.leads add column if not exists fbc text;

-- Venda marcada manualmente no dashboard (nada lê o WhatsApp).
alter table public.leads add column if not exists sale_status text check (sale_status in ('vendido'));
alter table public.leads add column if not exists sale_plan text check (sale_plan in ('trimestral', 'semestral', 'anual', 'avulso'));
alter table public.leads add column if not exists sale_value numeric(10,2);
alter table public.leads add column if not exists sold_at timestamptz;
alter table public.leads add column if not exists sale_event_id text;
alter table public.leads add column if not exists sale_capi_sent boolean not null default false;

create index if not exists leads_sale_status_idx on public.leads (sale_status);
create index if not exists leads_sold_at_idx on public.leads (sold_at desc);
