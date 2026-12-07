// Configuração central do projeto.
// Troque apenas aqui quando o Grupo VIP existir ou o WhatsApp mudar.

export const PIXEL_ID = process.env.NEXT_PUBLIC_PIXEL_ID || '1011928334024884';

// WhatsApp da Nutri Maria Ribeiro — caminho Sim (lead pronto)
export const WHATSAPP_NUMBER = '5521997514370';
export const WHATSAPP_URL =
  'https://wa.me/5521997514370?text=Oi%20Maria%2C%20preenchi%20o%20seu%20formul%C3%A1rio%20e%20queria%20saber%20mais%20sobre%20o%20seu%20acompanhamento.';

/**
 * Link do WhatsApp por lead (Fase 1 — fechar o ciclo).
 * Quando há código do lead (ex.: NR-8F3K2A), o texto pré-preenchido
 * inclui o código, para a conversa chegar identificada e o dashboard
 * saber qual lead, qual anúncio e se era Sim (preparado) ou Não.
 * Sem código, volta ao texto genérico de antes.
 */
export function buildWhatsAppUrl(leadCodeValue?: string | null): string {
  if (!leadCodeValue) return WHATSAPP_URL;
  const text = `Oi Maria, preenchi o seu formulário (código ${leadCodeValue}) e queria saber mais sobre o seu acompanhamento.`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

// Grupo VIP no WhatsApp — AINDA NÃO EXISTE.
// Deixe vazio enquanto não houver grupo. Quando criar o grupo, cole aqui
// o link de convite (ex.: https://chat.whatsapp.com/...) e a tela final
// do caminho "Não" passa a exibir o botão automaticamente.
// NÃO coloque aqui o placeholder https://wa.me/SEU_LINK_AQUI.
export const VIP_GROUP_URL = '';

export const LOGO_URL =
  'https://storage.tally.so/d676e4d1-814c-4394-8dc2-3e275acdbdb3/logo-sem-fundo-maria-ribeiro.png';

export const COLORS = {
  teal: '#57A4A0',
  tealLight: '#7FBAB7',
  pink: '#B4155A',
  ctaGreen: '#50BF41',
};

export const OBJETIVOS = [
  'Melhorar o funcionamento intestinal (Constipação/ Intestino preso)',
  'Emagrecimento (até 10kg)',
  'Emagrecimento (acima 10kg)',
  'Definição muscular',
  'Melhorar performance nos treinos',
  'Ganho de massa muscular',
  'Melhora na saúde',
] as const;

export const DESAFIOS = [
  'Problemas relacionados ao mau funcionamento do intestino',
  'Falta de tempo',
  'Ansiedade',
  'Organização e falta de rotina',
  'Efeito platô (peso estagnado)',
  'Fome emocional (descontar as emoções na comida)',
  'Problemas de saúde relacionados ao peso',
  'Falta de ânimo e disposição',
  'Baixa autoestima (não consigo olhar no espelho)',
  'Efeito sanfona ao longo da vida (emagrecer e engordar)',
] as const;
