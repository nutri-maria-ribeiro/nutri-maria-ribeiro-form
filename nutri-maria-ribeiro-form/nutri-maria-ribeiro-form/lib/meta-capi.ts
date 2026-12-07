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
};

type CapiPayloadEvent = {
  event_name: string;
  event_time: number;
  event_id: string;
  action_source: 'website';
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
    action_source: 'website',
    user_data: userData,
  };
  if (input.sourceUrl) event.event_source_url = input.sourceUrl;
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
    const data = (await res.json().catch(() => ({}))) as { events_received?: number; error?: { message?: string; code?: number } };
    if (!res.ok || data.error) {
      console.error('[CAPI] Meta rejeitou eventos:', data.error?.message || `HTTP ${res.status}`);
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
 * Quais eventos CAPI correspondem a um evento do funil.
 * Só eventos com telefone conhecido vão para a CAPI — ViewContent e FormStep
 * ficam só no Pixel do navegador (sem dado de usuário para melhorar o match).
 * WhatsAppClick vira dois eventos, igual ao navegador: Contact (padrão) +
 * WhatsAppClick (personalizado), com o mesmo event_id (a deduplicação da
 * Meta é por event_name + event_id, então não há conflito entre eles).
 */
export function capiEventsFor(
  eventName: string,
  base: Omit<CapiEventInput, 'eventName'>,
): CapiEventInput[] {
  const contentName = 'Formulario Nutri Maria Ribeiro';
  switch (eventName) {
    case 'LeadParcial':
      return [{ ...base, eventName: 'LeadParcial', customData: { content_name: contentName, step: 'whatsapp' } }];
    case 'Lead':
      return [
        {
          ...base,
          eventName: 'Lead',
          customData: { content_name: 'Formulario completo', lead_status: base.customData?.lead_status ?? undefined },
        },
      ];
    case 'LeadQualificado':
      return [{ ...base, eventName: 'LeadQualificado', customData: { content_name: contentName, lead_status: 'preparado' } }];
    case 'WhatsAppClick':
      return [
        { ...base, eventName: 'Contact', customData: { content_name: 'WhatsApp Sim' } },
        { ...base, eventName: 'WhatsAppClick', customData: { content_name: 'WhatsApp Sim' } },
      ];
    default:
      return [];
  }
}
