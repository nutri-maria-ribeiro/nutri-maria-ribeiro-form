export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';
  const key = 'nmr-session-id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `sess-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export function getAttribution(): Record<string, string | null> {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  return {
    utm_source: params.get('utm_source'),
    utm_medium: params.get('utm_medium'),
    utm_campaign: params.get('utm_campaign'),
    utm_content: params.get('utm_content'),
    utm_term: params.get('utm_term'),
    fbclid: params.get('fbclid'),
    referrer: document.referrer || null,
  };
}

/** Máscara brasileira: (00) 00000-0000 */
export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : '';
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Celular brasileiro válido: DDD + 9 dígitos, começando com 9. */
export function isValidBrazilianPhone(masked: string): boolean {
  const digits = masked.replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (digits[2] !== '9') return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return true;
}

export function phoneDigits(masked: string): string {
  return masked.replace(/\D/g, '');
}

/**
 * Código curto e estável do lead, derivado do session_id.
 * Ex.: session "8f3k2a..." -> "NR-8F3K2A". Vai no texto pré-preenchido
 * do link do WhatsApp, para identificar a conversa com o lead do
 * dashboard (e o anúncio que o trouxe) sem ler o WhatsApp.
 * 6 caracteres hex = ~16M combinações; junto com o telefone, identifica
 * o lead sem ambiguidade.
 */
export function leadCode(sessionId: string): string {
  const hex = (sessionId || '').replace(/[^a-fA-F0-9]/g, '').slice(0, 6).toUpperCase();
  return hex ? `NR-${hex}` : '';
}
