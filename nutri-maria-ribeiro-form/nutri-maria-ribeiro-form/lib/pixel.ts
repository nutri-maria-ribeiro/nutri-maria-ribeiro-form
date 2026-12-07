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

export function trackViewContent() {
  safeTrack('track', 'ViewContent', { content_name: 'Formulario Nutri Maria Ribeiro' });
}

export function trackFormStep(step: string) {
  safeTrack('trackCustom', 'FormStep', { step });
}

export function trackLeadParcial(params?: Record<string, unknown>) {
  safeTrack('trackCustom', 'LeadParcial', params);
}

export function trackLead(params?: Record<string, unknown>) {
  safeTrack('track', 'Lead', params);
}

export function trackLeadQualificado(params?: Record<string, unknown>) {
  safeTrack('trackCustom', 'LeadQualificado', params);
}

export function trackWhatsAppClick(params?: Record<string, unknown>) {
  safeTrack('track', 'Contact', { ...(params || {}), content_name: 'WhatsApp Sim' });
  safeTrack('trackCustom', 'WhatsAppClick', params);
}
