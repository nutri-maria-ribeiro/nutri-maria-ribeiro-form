// Identificador da sessão: usado como chave do lead no Supabase e como
// event_id base no funil. Estável por 24h (localStorage) para a mesma
// pessoa que volta ao formulário não virar dois leads.

const SESSION_KEY = 'nmr-session-id';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24h

function newSessionId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `s-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return newSessionId();
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { id?: string; createdAt?: number };
      if (parsed?.id && parsed.createdAt && Date.now() - parsed.createdAt < SESSION_TTL_MS) {
        return parsed.id;
      }
    }
  } catch {
    // localStorage indisponível: gera um id novo para a sessão.
  }
  const id = newSessionId();
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ id, createdAt: Date.now() }));
  } catch {
    // Sem localStorage, o id vale só para esta sessão.
  }
  return id;
}

export function getAttribution(): { utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; utm_content: string | null; utm_term: string | null; fbclid: string | null } {
  if (typeof window === 'undefined') return { utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null, utm_term: null, fbclid: null };
  const params = new URLSearchParams(window.location.search);
  return {
    utm_source: params.get('utm_source'),
    utm_medium: params.get('utm_medium'),
    utm_campaign: params.get('utm_campaign'),
    utm_content: params.get('utm_content'),
    utm_term: params.get('utm_term'),
    fbclid: params.get('fbclid'),
  };
}

export function phoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

// Formata o telefone em (00) 00000-0000 conforme o usuário digita.
export function maskPhone(value: string): string {
  const digits = phoneDigits(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

// DDD válido + 9 dígitos (celular brasileiro).
export function isValidBrazilianPhone(value: string): boolean {
  const digits = phoneDigits(value);
  if (digits.length !== 11) return false;
  if (digits[2] !== '9') return false;
  if (digits[0] === '0' || digits[1] === '0') return false;
  return true;
}
