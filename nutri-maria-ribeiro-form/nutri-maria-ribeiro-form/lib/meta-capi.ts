// Conversions API (CAPI) da Meta — envio server-side dos eventos de valor.
// O navegador continua disparando o Pixel (fbq). O servidor dispara o MESMO
// evento, com o MESMO event_id, para a Meta deduplicar (event_name + event_id).
// Sem META_CAPI_ACCESS_TOKEN configurado, tudo vira no-op: o formulário
// nunca quebra por causa da CAPI.
//
// Dados enviados (hasheados com SHA-256, como a Meta exige — nunca em texto):
//   ph: telefone com DDI (ex.: 5521997514370), fn/ln: primeiro/último nome.
// Também vão fbp/fbc (cookies do Pixel) e fbclid, quando disponíveis,
// além de IP e user-agent do request, para melhorar o match.
// O telefone em texto claro NUNCA é logado nem enviado fora do hash.

import { createHash } from 'crypto';

const PIXEL_ID = process.env.NEXT_PUBLIC_PIXEL_ID || process.env.META_PIXEL_ID || '1011928334024884';
const ACCESS_TOKEN = process.env.META_CAPI_ACCESS_TOKEN || '';
const TEST_EVENT_CODE = process.env.META_TEST_EVENT_CODE || '';

export function isCapiConfigured(): boolean {
  return Boolean(PIXEL_ID && ACCESS_TOKEN);
}

export function getCapiStatus() {
  return {
    configured: isCapiConfigured(),
    pixel_id: PIXEL_ID,
    test_event_code_configured: Boolean(TEST_EVENT_CODE),
    // Nunca expor o token, nem parcial.
  };
}

function sha256(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase(), 'utf8').digest('hex');
}

function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  // Telefone brasileiro sem DDI (11 dígitos) -> prefixa 55.
  const withCountry = digits.length === 11 ? `55${digits}` : digits;
  if (withCountry.length < 10 || withCountry.length > 15) return null;
  return withCountry;
}

function splitName(fullName: string | null | undefined): { fn: string | null; ln: string | null } {
  if (!fullName) return { fn: null, ln: null };
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { fn: null, ln: null };
  if (parts.length === 1) return { fn: parts[0], ln: null };
  return { fn: parts[0], ln: parts[parts.length - 1] };
}

export type CapiEventInput = {
  eventName: string;
  eventId: string;
  eventTime?: number; // epoch em segundos; padrão: agora
  phone?: string | null;
  nome?: string | null;
  fbclid?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  clientIp?: string | null;
  clientUserAgent?: string | null;
  sourceUrl?: string | null;
  customData?: Record<string, unknown>;
  // Fase 1 — venda no WhatsApp: a conversão aconteceu numa conversa,
  // não numa página. Padrão é 'website' (funil do formulário).
  actionSource?: 'website' | 'business_messaging' | 'chat';
  messagingChannel?: 'whatsapp';
};

type CapiPayloadEvent = {
  event_name: string;
  event_time: number;
  event_id: string;
  action_source: 'website' | 'business_messaging' | 'chat';
  messaging_channel?: 'whatsapp';
  event_source_url?: string;
  user_data: Record<string, unknown>;
  custom_data?: Record<string, unknown>;
};

function buildPayloadEvent(input: CapiEventInput): CapiPayloadEvent {
  const userData: Record<string, unknown> = {};
  const phone = normalizePhone(input.phone);
  if (phone) userData.ph = [sha256(phone)];
  const { fn, ln } = splitName(input.nome);
  if (fn) userData.fn = [sha256(fn)];
  if (ln) userData.ln = [sha256(ln)];
  if (input.fbclid) userData.fbclid = input.fbclid;
  if (input.fbp) userData.fbp = input.fbp;
  if (input.fbc) userData.fbc = input.fbc;
  if (input.clientIp) userData.client_ip_address = input.clientIp;
  if (input.clientUserAgent) userData.client_user_agent = input.clientUserAgent;

  const event: CapiPayloadEvent = {
    event_name: input.eventName,
    event_time: input.eventTime || Math.floor(Date.now() / 1000),
    event_id: input.eventId,
    action_source: input.actionSource || 'website',
    user_data: userData,
  };
  // business_messaging é o caminho da Meta para conversões que nascem
  // de uma conversa (WhatsApp). Não há página: sem event_source_url.
  if (input.actionSource === 'business_messaging' && input.messagingChannel) {
    event.messaging_channel = input.messagingChannel;
  }
  if (input.sourceUrl && input.actionSource !== 'business_messaging') event.event_source_url = input.sourceUrl;
  if (input.customData && Object.keys(input.customData).length > 0) event.custom_data = input.customData;
  return event;
}

/** Envia um ou mais eventos para a Conversions API. Retorna ok:false sem lançar erro. */
export async function sendCapiEvents(
  inputs: CapiEventInput[],
): Promise<{ ok: boolean; configured: boolean; eventsReceived?: number; error?: string }> {
  if (!isCapiConfigured()) return { ok: false, configured: false };
  if (inputs.length === 0) return { ok: true, configured: true, eventsReceived: 0 };

  const body: Record<string, unknown> = {
    data: inputs.map(buildPayloadEvent),
  };
  if (TEST_EVENT_CODE) body.test_event_code = TEST_EVENT_CODE;

  const controller = new AbortController();
  // Timeout curto de propósito: a CAPI nunca pode travar o formulário.
  // Se a Meta demorar, o evento do navegador já foi enviado e a
  // deduplicação não depende deste envio chegar.
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(ACCESS_TOKEN)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { events_received?: number; error?: { message?: string; code?: number; error_subcode?: number; error_user_title?: string; error_user_msg?: string; fbtrace_id?: string } };
    if (!res.ok || data.error) {
            // Loga o erro COMPLETO (código, subcódigo, título e fbtrace_id):
      // só a mensagem ("Invalid parameter") não diz qual parâmetro falhou.
      console.error('[CAPI] Meta rejeitou eventos:', JSON.stringify(data.error) || `HTTP ${res.status}`);
      return { ok: false, configured: true, error: data.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true, configured: true, eventsReceived: data.events_received ?? inputs.length };
  } catch (err) {
    console.error('[CAPI] Falha ao enviar eventos:', err instanceof Error ? err.message : 'erro desconhecido');
    return { ok: false, configured: true, error: err instanceof Error ? err.message : 'erro desconhecido' };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendCapiEvent(input: CapiEventInput) {
  return sendCapiEvents([input]);
}

/**
 * Fase 1 — evento de venda (Purchase) para a Conversions API.
 * A venda foi fechada numa conversa de WhatsApp, então o evento vai
 * como business_messaging/whatsapp, com o telefone hasheado e, quando
 * o lead guardou, fbp/fbc/fbclid do clique que o trouxe. O event_id é
 * o sale_event_id gravado no lead: reenviar com o mesmo id não duplica.
 */
export function saleCapiInput(args: {
  eventId: string;
  eventTime: number;
  phone: string | null;
  nome: string | null;
  fbclid?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  value: number;
  salePlan: string;
  leadStatus?: string | null;
}): CapiEventInput {
  return {
    eventName: 'Purchase',
    eventId: args.eventId,
    eventTime: args.eventTime,
    phone: args.phone,
    nome: args.nome,
    fbclid: args.fbclid ?? null,
    fbp: args.fbp ?? null,
    fbc: args.fbc ?? null,
    actionSource: 'business_messaging',
    messagingChannel: 'whatsapp',
    customData: {
      value: args.value,
      currency: 'BRL',
      content_name: 'Venda pacote Nutri Maria Ribeiro',
            // content_type 'product' EXIGE contents + content_ids: a Meta
      // rejeita o evento com "Invalid parameter" se ele vier sozinho
      // (foi o que quebrou o primeiro teste de venda, 07/12/2026).
      content_type: 'product',
      content_ids: [`plano-${args.salePlan}`],
      contents: [{ id: `plano-${args.salePlan}`, quantity: 1, item_price: args.value }],
      sale_plan: args.salePlan,
      lead_status: args.leadStatus ?? undefined,
    },
  };
}

/**
 * Quais eventos CAPI correspondem a um evento do funil.
 * Enxugamento 07/12/2026: só Lead e WhatsAppClick->Contact vão para a Meta.
 * FormStep, LeadParcial e LeadQualificado ficam SÓ no Supabase/dashboard
 * (a rota /api/events sempre grava no form_events antes de chamar isto) —
 * são diagnóstico de funil, não sinal de otimização. LeadQualificado era
 * duplicata do Lead Sim (Lead já leva lead_status=preparado) e
 * WhatsAppClick era cópia 1:1 do Contact.
 * ViewContent e FormStep ficam só no Pixel do navegador (sem dado de
 * usuário para melhorar o match) — ViewContent nem chega aqui.
 */
export function capiEventsFor(
  eventName: string,
  base: Omit<CapiEventInput, 'eventName'>,
): CapiEventInput[] {
  switch (eventName) {
    case 'Lead':
      return [
        {
          ...base,
          eventName: 'Lead',
          customData: { content_name: 'Formulario completo', lead_status: base.customData?.lead_status ?? undefined },
        },
      ];
    case 'WhatsAppClick':
      // Só o Contact (padrão). O WhatsAppClick personalizado foi removido.
      return [{ ...base, eventName: 'Contact', customData: { content_name: 'WhatsApp Sim' } }];
    default:
      return [];
  }
}
