import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!client) client = createClient(url, key);
  return client;
}

let adminClient: SupabaseClient | null = null;

// Cliente com a service_role key — SÓ no servidor (rotas de API).
// Bypassa o RLS: usar apenas para operações que o anon não pode fazer.
// O RLS das tabelas leads e form_events não tem política de DELETE para
// anon, então o DELETE com a chave anon é bloqueado em silêncio.
// A chave NUNCA pode ter prefixo NEXT_PUBLIC_ (ela não pode ir para o navegador).
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!adminClient) adminClient = createClient(url, key);
  return adminClient;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export type LeadRow = {
  id?: string;
  session_id: string;
  nome: string | null;
  whatsapp: string | null;
  objetivos: string[];
  desafios: string[];
  disposta_investir: string | null;
  status: 'parcial' | 'completo';
  lead_status: 'preparado' | 'nao_preparado' | null;
  last_step: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  fbclid: string | null;
  fbp: string | null;
  fbc: string | null;
  referrer: string | null;
  whatsapp_clicked: boolean;
  // Fase 1 — venda no WhatsApp: marcada manualmente no dashboard.
  sale_status: 'vendido' | null;
  sale_plan: 'trimestral' | 'semestral' | 'anual' | 'avulso' | null;
  sale_value: number | null;
  sold_at: string | null;
  sale_event_id: string | null;
  sale_capi_sent: boolean;
  created_at?: string;
  updated_at?: string;
};

export type FormEventRow = {
  session_id: string;
  event_name: string;
  step: string | null;
  created_at?: string;
};
