export const PIXEL_ID = '1011928334024884';
export const WHATSAPP_NUMBER = '5521997514370';

// Fase 1: o link do WhatsApp é genérico, sem código de lead. A Maria
// identifica o lead pelo número do WhatsApp, que aparece na conversa
// (remoção do código NR-XXXXXX a pedido de Rodrigo em 07/12/2026).
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  'Oi Maria, preenchi o seu formulário e queria saber mais sobre o seu acompanhamento.'
)}`;

// Grupo VIP não existe ainda: vazio até a Maria criar o grupo.
// Enquanto estiver vazio, o caminho "Não" mostra só "Grupo VIP em breve".
export const VIP_GROUP_URL = '';

export const LOGO_URL =
  'https://storage.tally.so/d676e4d1-814c-4394-8dc2-3e275acdbdb3/logo-sem-fundo-maria-ribeiro.png';

export const OBJETIVOS = [
  'Perder peso',
  'Ganhar massa muscular',
  'Melhorar o funcionamento do intestino',
  'Diminuir a compulsão alimentar',
  'Melhorar os exames laboratoriais',
  'Aprender a comer melhor',
  'Emagrecer e manter o peso perdido',
];

export const DESAFIOS = [
  'Não consigo resistir ao doce',
  'Tenho dificuldade em seguir um plano alimentar',
  'Não tenho tempo para cozinhar',
  'Sinto que estou sempre inchada',
  'Não sei o que comer no dia a dia',
  'Não consigo emagrecer de jeito nenhum',
  'Sinto compulsão por comida',
  'Não consigo ter constância com a dieta',
  'Fico sem energia ao longo do dia',
  'Preciso melhorar o intestino',
];
