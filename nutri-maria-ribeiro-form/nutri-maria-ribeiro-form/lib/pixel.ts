import { PIXEL_ID } from './config';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

export { PIXEL_ID };

export function loadPixel() {
  if (typeof window === 'undefined') return;
  if (window.fbq) return;
  // Snippet oficial da Meta Pixel (fbevents.js), adaptado para injeção via JS.
  const n = window as unknown as Record<string, unknown>;
  const fbq = (...args: unknown[]) => {
    const f = fbq as unknown as Record<string, unknown>;
    if (f.callMethod) {
      (f.callMethod as (...a: unknown[]) => void)(...args);
    } else {
      ((f.queue as unknown[]) || (f.queue = [])).push(args);
    }
  };
  const f = fbq as unknown as Record<string, unknown>;
  f.push = fbq;
  f.loaded = true;
  f.version = '2.0';
  f.queue = [];
  n.fbq = fbq;
  n._fbq = fbq;
  const t = document.createElement('script');
  t.async = true;
  t.src = 'https://connect.facebook.net/en_US/fbevents.js';
  const s = document.getElementsByTagName('script')[0];
  if (s && s.parentNode) s.parentNode.insertBefore(t, s);
  fbq('init', PIXEL_ID);
  fbq('track', 'PageView');
}

function safeTrack(...args: unknown[]) {
  if (typeof window === 'undefined' || !window.fbq) return;
  window.fbq(...args);
}

// eventId é o MESMO id enviado ao servidor para a Conversions API:
// a Meta deduplica navegador + servidor por (event_name, event_id).
function withEventId(eventId?: string) {
  return eventId ? { eventID: eventId } : undefined;
}

export function trackViewContent() {
  safeTrack('track', 'ViewContent', { content_name: 'Formulario Nutri Maria Ribeiro' });
}

export function trackLead(params?: Record<string, unknown>, eventId?: string) {
  safeTrack('track', 'Lead', params, withEventId(eventId));
}

// Enxugamento 07/12/2026: FormStep, LeadParcial e LeadQualificado NÃO vão
// mais para a Meta — só para o Supabase/dashboard (via /api/events), onde
// o funil continua lendo cada etapa. Para a Meta ficam só PageView,
// ViewContent, Lead, Contact e Purchase (Fase 1). O Lead já carrega
// lead_status=preparado quando é Sim, então LeadQualificado era duplicata.
export function trackWhatsAppClick(params?: Record<string, unknown>, eventId?: string) {
  // Só o Contact (padrão). O WhatsAppClick personalizado era cópia 1:1
  // do Contact, no mesmo clique e com o mesmo event_id — removido.
  safeTrack('track', 'Contact', { ...(params || {}), content_name: 'WhatsApp Sim' }, withEventId(eventId));
}
