'use client';

import { useEffect, useMemo, useState } from 'react';
import type { LeadRow } from '@/lib/supabase';

type EventRow = { session_id: string; event_name: string; step: string | null; created_at: string };

type Filter = 'todos' | 'parciais' | 'sim' | 'nao';

type StageFilter = 'todas' | 'intro' | 'nome' | 'whatsapp' | 'objetivos' | 'desafios' | 'investir' | 'completo' | 'whatsapp_click';

// Ambiente de roteiros de vídeo da Maria, ao lado do funil no dashboard.
type RoteiroStatus = 'ideia' | 'pronto' | 'gravado' | 'postado';

type RoteiroRow = {
  id: string;
  titulo: string;
  categoria: string | null;
  status: RoteiroStatus;
  conteudo: string;
  tags: string[] | null;
  link: string | null;
  created_at: string;
  updated_at: string;
};

const ROTEIRO_QUICK_TAGS = ['Remarketing', 'Orgânico', 'Anúncio', 'Captação', 'Prova social', 'Bastidores'];

// Tempo estimado de fala: ~130 palavras por minuto falando para a câmera.
function roteiroSpeechTime(conteudo: string): string | null {
  const words = (conteudo || '').trim().split(/\s+/).filter(Boolean).length;
  if (!words) return null;
  const seconds = Math.round((words / 130) * 60);
  if (seconds < 60) return `${words} palavras · ≈ ${seconds}s de fala`;
  const min = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${words} palavras · ≈ ${min}min${rest ? String(rest).padStart(2, '0') : ''} de fala`;
}

const ROTEIRO_STATUS: { id: RoteiroStatus; label: string; classes: string }[] = [
  { id: 'ideia', label: 'Ideia', classes: 'bg-amber-100 text-amber-800' },
  { id: 'pronto', label: 'Pronto p/ gravar', classes: 'bg-sky-100 text-sky-800' },
  { id: 'gravado', label: 'Gravado', classes: 'bg-violet-100 text-violet-800' },
  { id: 'postado', label: 'Postado', classes: 'bg-green-100 text-green-800' },
];

function roteiroStatusLabel(status: string): string {
  return ROTEIRO_STATUS.find((s) => s.id === status)?.label || status;
}

function roteiroStatusClasses(status: string): string {
  return ROTEIRO_STATUS.find((s) => s.id === status)?.classes || 'bg-neutral-100 text-neutral-700';
}

const STEP_LABELS: Record<string, string> = {
  intro: 'Introdução',
  nome: 'Nome',
  whatsapp: 'WhatsApp',
  objetivos: 'Objetivos',
  desafios: 'Desafios',
  investir: 'Investir (Sim/Não)',
  final: 'Final',
};

function waLink(phone: string | null): string {
  if (!phone) return '#';
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}`;
}

function waLinkWithMessage(phone: string | null, message: string): string {
  if (!phone) return '#';
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function firstName(nome: string | null): string {
  const n = (nome || '').trim();
  if (!n) return '';
  return n.split(/\s+/)[0];
}

function toCsv(leads: LeadRow[]): string {
  const header = ['nome', 'whatsapp', 'status', 'lead_status', 'ultima_etapa', 'objetivos', 'desafios', 'disposta_investir', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'created_at', 'venda_status', 'venda_plano', 'venda_valor', 'venda_data', 'venda_meta_enviada'];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = leads.map((l) =>
    [l.nome, l.whatsapp, l.status, l.lead_status, l.last_step, (l.objetivos || []).join('; '), (l.desafios || []).join('; '), l.disposta_investir, l.utm_source, l.utm_medium, l.utm_campaign, l.utm_content, l.created_at, l.sale_status, l.sale_plan, l.sale_value, l.sold_at, l.sale_capi_sent].map(esc).join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

// Fase 1 — planos da Nutri (valores que a Maria já passou).
const SALE_PLANS = [
  { id: 'trimestral', label: 'Trimestral', value: 960 },
  { id: 'semestral', label: 'Semestral', value: 1800 },
  { id: 'anual', label: 'Anual', value: 2160 },
  { id: 'avulso', label: 'Avulso', value: null },
] as const;

function brl(value: number | null | undefined): string {
  if (value == null) return '—';
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function defaultMessage(l: LeadRow): string {
  const nome = firstName(l.nome) || 'tudo bem';
  const objetivos = (l.objetivos || []).join(', ');
  if (l.status === 'parcial') {
    return `Oi ${nome}, aqui é a Maria Ribeiro. Vi que você começou a preencher meu formulário depois de ver meu anúncio, mas não conseguiu terminar. Ficou alguma dúvida por lá? Se quiser, me conta o que te fez procurar ajuda que eu te explico rapidinho como funciona o acompanhamento, sem compromisso.`;
  }
  if (l.lead_status === 'preparado') {
    const objetivo = objetivos
      ? `Vi que seu objetivo é ${objetivos}.`
      : 'Vi que você quer cuidar da sua saúde com leveza.';
    return `Oi ${nome}, aqui é a Maria Ribeiro. Obrigada por completar meu formulário depois de ver meu anúncio, obrigada pela confiança. ${objetivo} Quer que eu te explique rapidinho como funciona o acompanhamento? É sem compromisso.`;
  }
  return `Oi ${nome}, aqui é a Maria Ribeiro. Obrigada por responder meu formulário. Vi que agora talvez não seja o melhor momento para começar, e está tudo bem. Se quiser, posso te explicar rapidinho como funciona o acompanhamento, sem compromisso, e você decide com calma.`;
}

const PLAYBOOK: { title: string; text: string }[] = [
  {
    title: 'Abrir a conversa',
    text: 'Cumprimente pelo nome, lembre que a pessoa começou o formulário depois de ver o anúncio e pergunte se ficou alguma dúvida. Não ofereça nada logo de cara.',
  },
  {
    title: 'Descobrir o motivo',
    text: 'Pergunte o que mais incomoda hoje, se é o intestino, o peso, a energia ou a rotina. Deixe a pessoa falar antes de explicar qualquer coisa.',
  },
  {
    title: 'Gerar necessidade com empatia',
    text: 'Mostre que você entendeu o motivo dela e conte, com calma, como outras mulheres com o mesmo objetivo passaram por isso. Sem prometer resultado e sem pressionar.',
  },
  {
    title: 'Convidar sem pressão',
    text: 'Ofereça explicar rapidinho como funciona o acompanhamento e deixe ela decidir. Se ela quiser pensar, está tudo bem.',
  },
  {
    title: 'Se disser não',
    text: 'Agradeça pela atenção, diga que a porta fica aberta e não insista. Uma resposta gentil agora vale mais do que uma venda forçada.',
  },
  {
    title: 'Um toque gentil após 24h',
    text: 'Se ela não responder, mande só uma mensagem curta no dia seguinte, perguntando se ficou alguma dúvida. Só uma, sem insistir.',
  },
];

type FunnelStage = {
  id: StageFilter;
  label: string;
  color: string;
  width: number;
  pulse: boolean;
  hint: string;
};

type RecoveryLead = LeadRow & {
  recovery_status?: string | null;
  recovery_at?: string | null;
};

// Recuperação inteligente: quem parou no meio do caminho, agrupado pela
// etapa em que parou. Quanto mais longe foi, mais quente e maior a prioridade.
const RECOVERY_GROUPS: {
  id: string;
  steps: string[];
  titulo: string;
  temperatura: string;
  classes: string;
  leitura: string;
  estrategia: string;
}[] = [
  {
    id: 'investir',
    steps: ['desafios', 'investir', 'final'],
    titulo: 'Parou na pergunta do investimento',
    temperatura: 'Quente',
    classes: 'bg-red-100 text-red-800',
    leitura: 'Respondeu objetivos e desafios e travou bem na hora de dizer se está disposta a investir. O interesse existe, a dúvida provavelmente é preço, medo de não funcionar ou vergonha de dizer não.',
    estrategia: 'Abordar primeiro, no mesmo dia. Reconhecer o que ela contou, tirar a pressão da decisão e abrir espaço para ela perguntar valores e como funciona. Nada de empurrar pacote na primeira mensagem.',
  },
  {
    id: 'desafios',
    steps: ['objetivos'],
    titulo: 'Parou nos desafios',
    temperatura: 'Morno',
    classes: 'bg-amber-100 text-amber-800',
    leitura: 'Contou o objetivo, mas não quis abrir os desafios. Pode ser pressa, distração ou receio de se expor. Você já sabe o que ela quer, falta saber o que atrapalha.',
    estrategia: 'Usar o objetivo que ela declarou como ponte e fazer uma pergunta leve sobre a maior dificuldade hoje. A conversa nasce da resposta dela, não de uma oferta.',
  },
  {
    id: 'objetivos',
    steps: ['whatsapp', 'nome', 'intro'],
    titulo: 'Parou logo depois do WhatsApp',
    temperatura: 'Frio',
    classes: 'bg-sky-100 text-sky-800',
    leitura: 'Só deixou nome e telefone. Interesse inicial, mas ainda sem nenhuma informação sobre objetivo. É o grupo mais frio e o maior em volume com o tempo.',
    estrategia: 'Mensagem curta de apresentação, lembrando do anúncio e perguntando se ficou alguma dúvida. Objetivo aqui é só abrir conversa, sem explicar o acompanhamento inteiro.',
  },
];

function recoveryGroupOf(l: LeadRow) {
  return RECOVERY_GROUPS.find((g) => g.steps.includes(l.last_step || '')) || RECOVERY_GROUPS[2];
}

function lowerFirst(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

// Mensagem pronta por etapa, humanizada, sem emoji e sem separadores.
function recoveryMessage(l: LeadRow): string {
  const nome = firstName(l.nome) || 'tudo bem';
  const objetivo = (l.objetivos || [])[0];
  const desafio = (l.desafios || [])[0];
  const group = recoveryGroupOf(l).id;
  if (group === 'investir') {
    const ponte = desafio
      ? `Você contou que ${lowerFirst(desafio)} é o que mais pesa para você hoje, e eu entendo bem esse sentimento.`
      : 'Você respondeu quase tudo e parou bem no finalzinho.';
    return `Oi ${nome}, aqui é a Maria Ribeiro. Vi que você começou a responder meu formulário depois de ver meu anúncio. ${ponte} Imagino que tenha ficado alguma dúvida sobre como funciona o acompanhamento ou sobre valores. Posso te explicar com calma, sem nenhuma pressão para decidir agora?`;
  }
  if (group === 'desafios') {
    const ponte = objetivo
      ? `Vi que seu objetivo é ${lowerFirst(objetivo)}.`
      : 'Vi que você começou a responder meu formulário.';
    return `Oi ${nome}, aqui é a Maria Ribeiro. ${ponte} Queria entender melhor o que mais te atrapalha hoje para te mostrar o caminho certo. Posso te fazer uma perguntinha rápida por aqui mesmo?`;
  }
  return `Oi ${nome}, aqui é a Maria Ribeiro. Vi que você começou a responder meu formulário depois de ver meu anúncio e parou bem no comecinho. Ficou alguma dúvida sobre o acompanhamento? Posso te explicar rapidinho como funciona, sem compromisso.`;
}

function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) return 'há menos de 1h';
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'há 1 dia' : `há ${days} dias`;
}

const RECOVERY_STATUS_LABELS: Record<string, { label: string; classes: string }> = {
  pendente: { label: 'Pendente', classes: 'bg-neutral-200 text-neutral-800' },
  chamado: { label: 'Chamado', classes: 'bg-sky-100 text-sky-800' },
  respondeu: { label: 'Respondeu', classes: 'bg-green-100 text-green-800' },
  sem_resposta: { label: 'Sem resposta', classes: 'bg-amber-100 text-amber-800' },
};

// Temperatura do lead: o quanto ele avançou e declarou intenção.
function leadTemperature(l: LeadRow): { score: number; label: string } {
  let score = 30;
  if (l.status === 'parcial') {
    score = l.last_step === 'desafios' || l.last_step === 'investir' ? 65 : l.last_step === 'objetivos' ? 50 : 30;
  } else if (l.lead_status === 'preparado') {
    score = l.whatsapp_clicked ? 100 : 85;
  } else {
    score = 40;
  }
  if (l.sale_status === 'vendido') score = 100;
  return { score, label: score >= 80 ? 'Quente' : score >= 50 ? 'Morno' : 'Frio' };
}

function initials(nome: string | null): string {
  const parts = (nome || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

const FUNNEL_STAGES: FunnelStage[] = [
  { id: 'intro', label: 'Abriu o formulário', color: '#34D399', width: 100, pulse: false, hint: 'Quem abriu e saiu aqui nem deixou contato.' },
  { id: 'nome', label: 'Chegou ao nome', color: '#2BB673', width: 88, pulse: false, hint: 'Quem chegou ao nome já mostrou interesse.' },
  { id: 'whatsapp', label: 'Informou WhatsApp', color: '#57A4A0', width: 77, pulse: true, hint: 'Aqui já dá para entrar em contato. O lead já deixou o telefone, mesmo sem terminar o formulário.' },
  { id: 'objetivos', label: 'Respondeu objetivos', color: '#3E8E8A', width: 67, pulse: false, hint: 'Primeira pergunta do formulário, sobre os objetivos.' },
  { id: 'desafios', label: 'Respondeu desafios', color: '#2F7D7A', width: 58, pulse: false, hint: 'Segunda pergunta do formulário, sobre os desafios.' },
  { id: 'investir', label: 'Completou (Sim/Não)', color: '#256B68', width: 50, pulse: false, hint: 'Quem completou o formulário, pronto ou não para investir.' },
  { id: 'whatsapp_click', label: 'Clicou em Falar com a Nutri', color: '#1E3A4C', width: 43, pulse: true, hint: 'Esse lead já clicou em Falar com a Nutri. É o mais quente de todos.' },
];

const STAGE_FILTER_LABELS: Record<StageFilter, string> = {
  todas: 'Todas as etapas',
  intro: 'Abriu o formulário',
  nome: 'Chegou ao nome',
  whatsapp: 'Informou WhatsApp',
  objetivos: 'Respondeu objetivos',
  desafios: 'Respondeu desafios',
  investir: 'Completou (Sim/Não)',
  completo: 'Completou',
  whatsapp_click: 'Clicou em Falar com a Nutri',
};

function stageMatches(l: LeadRow, stage: StageFilter): boolean {
  if (stage === 'todas') return true;
  if (stage === 'completo') return l.status === 'completo';
  if (stage === 'whatsapp_click') return l.whatsapp_clicked;
  if (stage === 'investir') return l.last_step === 'investir' || l.status === 'completo';
  return l.last_step === stage;
}

// Ícone de cada etapa do funil (Opção 3 do Canva: cartões com ícones).
function StageIcon({ stage }: { stage: StageFilter }) {
  const paths: Record<string, React.ReactNode> = {
    intro: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    nome: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
      </>
    ),
    whatsapp: <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.4A8.5 8.5 0 1 1 21 11.5Z" />,
    objetivos: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" fill="currentColor" />
      </>
    ),
    desafios: <path d="m3 20 6.5-11 4 6 2.5-3.5L21 20H3Z" />,
    investir: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="m9 13 2 2 4-4" />
      </>
    ),
    whatsapp_click: (
      <>
        <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.1-5.3A8.5 8.5 0 1 1 21 11.5Z" />
        <path d="m8.5 12 2.5 2.5 4.5-5" />
      </>
    ),
  };
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
      {paths[stage] || paths.intro}
    </svg>
  );
}

export default function Dashboard() {
  const [password, setPassword] = useState('');
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [leads, setLeads] = useState<RecoveryLead[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [filter, setFilter] = useState<Filter>('todos');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('todas');
  const [deleteTarget, setDeleteTarget] = useState<LeadRow | null>(null);
  const [deleteText, setDeleteText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Fase 1 — marcar venda fechada (e devolver o Purchase para o Meta).
  const [saleTarget, setSaleTarget] = useState<LeadRow | null>(null);
  const [salePlan, setSalePlan] = useState<string>('trimestral');
  const [saleValue, setSaleValue] = useState('960');
  const [saleSaving, setSaleSaving] = useState(false);
  const [saleError, setSaleError] = useState('');
  const [saleNotice, setSaleNotice] = useState('');
  const [resendingId, setResendingId] = useState<string | null>(null);

  const [panelSearch, setPanelSearch] = useState('');
  const [panelSort, setPanelSort] = useState<'recentes' | 'antigos' | 'nome'>('recentes');
  const [panelPage, setPanelPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showPlaybook, setShowPlaybook] = useState(false);

  // Coluna lateral: Dashboard (funil), Recuperação e Roteiros da Maria.
  const [view, setView] = useState<'funil' | 'recuperacao' | 'roteiros'>('funil');
  const [recoveryFilter, setRecoveryFilter] = useState<'pendentes' | 'chamados' | 'todos'>('pendentes');
  const [expandedRecoveryId, setExpandedRecoveryId] = useState<string | null>(null);
  const [recoveryMessages, setRecoveryMessages] = useState<Record<string, string>>({});
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [copiedRecoveryId, setCopiedRecoveryId] = useState<string | null>(null);
  const [markingRecoveryId, setMarkingRecoveryId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [roteiros, setRoteiros] = useState<RoteiroRow[]>([]);
  const [roteirosLoaded, setRoteirosLoaded] = useState(false);
  const [roteirosLoading, setRoteirosLoading] = useState(false);
  const [roteirosError, setRoteirosError] = useState('');
  const [roteiroSearch, setRoteiroSearch] = useState('');
  const [roteiroStatusFilter, setRoteiroStatusFilter] = useState<'todos' | RoteiroStatus>('todos');
  const [roteiroTagFilter, setRoteiroTagFilter] = useState<string>('todas');
  const [roteiroSort, setRoteiroSort] = useState<'recentes' | 'antigos' | 'titulo'>('recentes');
  const [expandedRoteiroId, setExpandedRoteiroId] = useState<string | null>(null);
  const [copiedRoteiroId, setCopiedRoteiroId] = useState<string | null>(null);
  // Editor de roteiro: editingId null = novo roteiro.
  const [roteiroEditorOpen, setRoteiroEditorOpen] = useState(false);
  const [editingRoteiroId, setEditingRoteiroId] = useState<string | null>(null);
  const [roteiroTitulo, setRoteiroTitulo] = useState('');
  const [roteiroCategoria, setRoteiroCategoria] = useState('');
  const [roteiroStatus, setRoteiroStatus] = useState<RoteiroStatus>('ideia');
  const [roteiroConteudo, setRoteiroConteudo] = useState('');
  const [roteiroTags, setRoteiroTags] = useState('');
  const [roteiroLink, setRoteiroLink] = useState('');
  const [roteiroSaving, setRoteiroSaving] = useState(false);
  const [roteiroSaveError, setRoteiroSaveError] = useState('');
  const [roteiroDeleteTarget, setRoteiroDeleteTarget] = useState<RoteiroRow | null>(null);
  const [roteiroDeleting, setRoteiroDeleting] = useState(false);

  function selectStage(stage: StageFilter) {
    setStageFilter(stage);
    setPanelPage(1);
    setExpandedId(null);
    setShowPlaybook(false);
  }

  async function login(e?: React.FormEvent) {
    e?.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/leads', { headers: { 'x-dashboard-password': password } });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível carregar o dashboard.');
      setLeads(data.leads || []);
      setEvents(data.events || []);
      setAuthed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar.');
    } finally {
      setLoading(false);
    }
  }

  const stageCounts = useMemo(() => {
    const byLastStep = (step: string) => leads.filter((l) => l.last_step === step).length;
    return {
      todas: leads.length,
      intro: byLastStep('intro'),
      nome: byLastStep('nome'),
      whatsapp: byLastStep('whatsapp'),
      objetivos: byLastStep('objetivos'),
      desafios: byLastStep('desafios'),
      investir: byLastStep('investir'),
      completo: leads.filter((l) => l.status === 'completo').length,
      whatsapp_click: leads.filter((l) => l.whatsapp_clicked).length,
    } as Record<StageFilter, number>;
  }, [leads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (filter === 'parciais' && l.status !== 'parcial') return false;
      if (filter === 'sim' && l.lead_status !== 'preparado') return false;
      if (filter === 'nao' && l.lead_status !== 'nao_preparado') return false;
      if (!stageMatches(l, stageFilter)) return false;
      if (q && !(l.nome || '').toLowerCase().includes(q) && !(l.whatsapp || '').includes(q)) return false;
      return true;
    });
  }, [leads, filter, search, stageFilter]);

  const selectedLead = filtered.find((l) => l.session_id === selectedLeadId) || filtered[0] || null;

  async function confirmDelete() {
    if (!deleteTarget) return;
    if (deleteText.trim().toUpperCase() !== 'EXCLUIR') return;
    setDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch('/api/leads', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'x-dashboard-password': password },
        body: JSON.stringify({ session_id: deleteTarget.session_id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível excluir o lead.');
      setLeads((prev) => prev.filter((l) => l.session_id !== deleteTarget.session_id));
      setEvents((prev) => prev.filter((e) => e.session_id !== deleteTarget.session_id));
      setDeleteTarget(null);
      setDeleteText('');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Erro ao excluir.');
    } finally {
      setDeleting(false);
    }
  }

  function openSale(l: LeadRow) {
    setSaleTarget(l);
    setSalePlan('trimestral');
    setSaleValue('960');
    setSaleError('');
    setSaleNotice('');
  }

  function pickSalePlan(planId: string) {
    setSalePlan(planId);
    const plan = SALE_PLANS.find((p) => p.id === planId);
    if (plan?.value != null) setSaleValue(String(plan.value));
  }

  async function confirmSale() {
    if (!saleTarget) return;
    const value = Number(String(saleValue).replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) {
      setSaleError('Informe um valor válido em reais.');
      return;
    }
    setSaleSaving(true);
    setSaleError('');
    setSaleNotice('');
    try {
      const res = await fetch('/api/leads/sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-dashboard-password': password },
        body: JSON.stringify({ session_id: saleTarget.session_id, plan: salePlan, value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível marcar a venda.');
      const soldAt = data.sale?.sold_at || new Date().toISOString();
      setLeads((prev) =>
        prev.map((l) =>
          l.session_id === saleTarget.session_id
            ? { ...l, sale_status: 'vendido', sale_plan: salePlan as LeadRow['sale_plan'], sale_value: value, sold_at: soldAt, sale_capi_sent: Boolean(data.capi?.sent) }
            : l
        )
      );
      setSaleNotice(
        data.capi?.sent
          ? `Venda marcada e enviada para o Meta (${brl(value)}).`
          : 'Venda marcada no dashboard, mas o envio para o Meta falhou — use “Reenviar p/ Meta” na linha do lead.'
      );
      setSaleTarget(null);
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : 'Erro ao marcar a venda.');
    } finally {
      setSaleSaving(false);
    }
  }

  async function resendSale(l: LeadRow) {
    setResendingId(l.session_id);
    setSaleNotice('');
    try {
      const res = await fetch('/api/leads/sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-dashboard-password': password },
        body: JSON.stringify({ session_id: l.session_id, resend: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível reenviar.');
      if (data.capi?.sent) {
        setLeads((prev) => prev.map((x) => (x.session_id === l.session_id ? { ...x, sale_capi_sent: true } : x)));
        setSaleNotice(`Purchase reenviado para o Meta (${brl(l.sale_value)}).`);
      } else {
        throw new Error(data.capi?.error || 'A Meta não recebeu o evento.');
      }
    } catch (err) {
      setSaleNotice(err instanceof Error ? `Reenvio falhou: ${err.message}` : 'Reenvio falhou.');
    } finally {
      setResendingId(null);
    }
  }

  const kpis = useMemo(() => {
    const completos = leads.filter((l) => l.status === 'completo');
    const whatsappClickSessions = new Set(events.filter((e) => e.event_name === 'WhatsAppClick').map((e) => e.session_id)).size;
    return {
      visitas: new Set(events.filter((e) => e.event_name === 'ViewContent').map((e) => e.session_id)).size || leads.length,
      iniciados: leads.length,
      completos: completos.length,
      sim: leads.filter((l) => l.lead_status === 'preparado').length,
      nao: leads.filter((l) => l.lead_status === 'nao_preparado').length,
      parciais: leads.filter((l) => l.status === 'parcial').length,
      whatsappClicks: whatsappClickSessions || leads.filter((l) => l.whatsapp_clicked).length,
      vendas: leads.filter((l) => l.sale_status === 'vendido').length,
      faturamento: leads.filter((l) => l.sale_status === 'vendido').reduce((sum, l) => sum + (Number(l.sale_value) || 0), 0),
    };
  }, [leads, events]);

  const funnel = useMemo(() => {
    const distinct = (name: string, step?: string) =>
      new Set(events.filter((e) => e.event_name === name && (!step || e.step === step)).map((e) => e.session_id)).size;
    const view = distinct('ViewContent') || leads.length;
    const steps = [
      { id: 'intro' as StageFilter, label: 'Abriu o formulário', value: view },
      { id: 'nome' as StageFilter, label: 'Chegou ao nome', value: distinct('FormStep', 'nome') || leads.length },
      { id: 'whatsapp' as StageFilter, label: 'Informou WhatsApp (lead parcial criado)', value: distinct('LeadParcial') || leads.filter((l) => l.whatsapp).length },
      { id: 'objetivos' as StageFilter, label: 'Respondeu objetivos', value: distinct('FormStep', 'objetivos') || 0 },
      { id: 'desafios' as StageFilter, label: 'Respondeu desafios', value: distinct('FormStep', 'desafios') || 0 },
      { id: 'investir' as StageFilter, label: 'Completou (Sim/Não)', value: leads.filter((l) => l.status === 'completo').length },
      { id: 'whatsapp_click' as StageFilter, label: 'Clicou em Falar com a Nutri (WhatsApp)', value: distinct('WhatsAppClick') || leads.filter((l) => l.whatsapp_clicked).length },
    ];
    return steps.map((s, i) => ({ ...s, pct: view ? Math.round((s.value / view) * 100) : 0, drop: i === 0 ? 0 : steps[i - 1].value - s.value }));
  }, [events, leads]);

  const funnelById = useMemo(() => {
    const map = new Map<StageFilter, { value: number; pct: number; drop: number }>();
    funnel.forEach((f) => map.set(f.id, { value: f.value, pct: f.pct, drop: f.drop }));
    return map;
  }, [funnel]);

  const stageLeads = useMemo(() => leads.filter((l) => stageMatches(l, stageFilter)), [leads, stageFilter]);

  const panelLeads = useMemo(() => {
    const q = panelSearch.trim().toLowerCase();
    const list = stageLeads.filter(
      (l) => !q || (l.nome || '').toLowerCase().includes(q) || (l.whatsapp || '').includes(q)
    );
    const sorted = [...list].sort((a, b) => {
      if (panelSort === 'nome') return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return panelSort === 'antigos' ? ta - tb : tb - ta;
    });
    return sorted;
  }, [stageLeads, panelSearch, panelSort]);

  const panelPageSize = 5;
  const panelTotalPages = Math.max(1, Math.ceil(panelLeads.length / panelPageSize));
  const panelPageSafe = Math.min(panelPage, panelTotalPages);
  const panelVisible = panelLeads.slice((panelPageSafe - 1) * panelPageSize, panelPageSafe * panelPageSize);

  const selectedStage = FUNNEL_STAGES.find((s) => s.id === stageFilter);
  const selectedFunnel = stageFilter === 'todas' ? null : funnelById.get(stageFilter);

  function exportCsv() {
    const blob = new Blob(['\ufeff' + toCsv(filtered)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leads-maria-ribeiro-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyMessage(l: LeadRow) {
    const msg = messages[l.session_id] ?? defaultMessage(l);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    setCopiedId(l.session_id);
    window.setTimeout(() => setCopiedId((cur) => (cur === l.session_id ? null : cur)), 2000);
  }

  // --- Roteiros da Maria ---

  async function loadRoteiros() {
    setRoteirosLoading(true);
    setRoteirosError('');
    try {
      const res = await fetch('/api/roteiros', { headers: { 'x-dashboard-password': password } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível carregar os roteiros.');
      setRoteiros(data.roteiros || []);
      setRoteirosLoaded(true);
    } catch (err) {
      setRoteirosError(err instanceof Error ? err.message : 'Erro ao carregar os roteiros.');
    } finally {
      setRoteirosLoading(false);
    }
  }

  function openView(next: 'funil' | 'recuperacao' | 'roteiros') {
    setView(next);
    // Slug na URL: /dashboard para o funil, /recuperacao e /roteiros nas outras abas.
    window.history.pushState(null, '', next === 'roteiros' ? '/roteiros' : next === 'recuperacao' ? '/recuperacao' : '/dashboard');
    if (next === 'roteiros' && !roteirosLoaded && !roteirosLoading) void loadRoteiros();
  }

  // Abrir direto por /roteiros ou /recuperacao (ou voltar/avançar) cai na aba certa.
  useEffect(() => {
    const syncFromUrl = () => {
      const path = window.location.pathname;
      setView(path.startsWith('/roteiros') ? 'roteiros' : path.startsWith('/recuperacao') ? 'recuperacao' : 'funil');
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  useEffect(() => {
    if (authed && view === 'roteiros' && !roteirosLoaded && !roteirosLoading) void loadRoteiros();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, view]);

  function openNewRoteiro() {
    setEditingRoteiroId(null);
    setRoteiroTitulo('');
    setRoteiroCategoria('');
    setRoteiroStatus('ideia');
    setRoteiroConteudo('');
    setRoteiroTags('');
    setRoteiroLink('');
    setRoteiroSaveError('');
    setRoteiroEditorOpen(true);
  }

  function openEditRoteiro(r: RoteiroRow) {
    setEditingRoteiroId(r.id);
    setRoteiroTitulo(r.titulo || '');
    setRoteiroCategoria(r.categoria || '');
    setRoteiroStatus(r.status || 'ideia');
    setRoteiroConteudo(r.conteudo || '');
    setRoteiroTags((r.tags || []).join(', '));
    setRoteiroLink(r.link || '');
    setRoteiroSaveError('');
    setRoteiroEditorOpen(true);
  }

  function toggleQuickTag(tag: string) {
    const current = roteiroTags.split(',').map((t) => t.trim()).filter(Boolean);
    const exists = current.some((t) => t.toLowerCase() === tag.toLowerCase());
    const next = exists ? current.filter((t) => t.toLowerCase() !== tag.toLowerCase()) : [...current, tag];
    setRoteiroTags(next.join(', '));
  }

  async function saveRoteiro() {
    if (!roteiroTitulo.trim()) {
      setRoteiroSaveError('Informe o título do roteiro.');
      return;
    }
    setRoteiroSaving(true);
    setRoteiroSaveError('');
    try {
      const res = await fetch('/api/roteiros', {
        method: editingRoteiroId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'x-dashboard-password': password },
        body: JSON.stringify({
          id: editingRoteiroId,
          titulo: roteiroTitulo.trim(),
          categoria: roteiroCategoria.trim() || null,
          status: roteiroStatus,
          conteudo: roteiroConteudo,
          tags: roteiroTags.split(',').map((t) => t.trim()).filter(Boolean),
          link: roteiroLink.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível salvar o roteiro.');
      const saved = data.roteiro as RoteiroRow;
      setRoteiros((prev) => {
        const exists = prev.some((r) => r.id === saved.id);
        const list = exists ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev];
        return [...list].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      });
      setRoteiroEditorOpen(false);
      setExpandedRoteiroId(saved.id);
    } catch (err) {
      setRoteiroSaveError(err instanceof Error ? err.message : 'Erro ao salvar o roteiro.');
    } finally {
      setRoteiroSaving(false);
    }
  }

  async function confirmDeleteRoteiro() {
    if (!roteiroDeleteTarget) return;
    setRoteiroDeleting(true);
    try {
      const res = await fetch('/api/roteiros', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'x-dashboard-password': password },
        body: JSON.stringify({ id: roteiroDeleteTarget.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível excluir o roteiro.');
      setRoteiros((prev) => prev.filter((r) => r.id !== roteiroDeleteTarget.id));
      setRoteiroDeleteTarget(null);
    } catch (err) {
      setRoteirosError(err instanceof Error ? err.message : 'Erro ao excluir o roteiro.');
      setRoteiroDeleteTarget(null);
    } finally {
      setRoteiroDeleting(false);
    }
  }

  function copyRoteiro(r: RoteiroRow) {
    const text = [r.titulo, r.conteudo].filter(Boolean).join('\n\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedRoteiroId(r.id);
    window.setTimeout(() => setCopiedRoteiroId((cur) => (cur === r.id ? null : cur)), 2000);
  }

  async function duplicateRoteiro(r: RoteiroRow) {
    try {
      const res = await fetch('/api/roteiros', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-dashboard-password': password },
        body: JSON.stringify({
          titulo: `${r.titulo} (cópia)`,
          categoria: r.categoria,
          status: 'ideia',
          conteudo: r.conteudo,
          tags: r.tags || [],
          link: null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível duplicar o roteiro.');
      setRoteiros((prev) => [data.roteiro as RoteiroRow, ...prev]);
      setExpandedRoteiroId((data.roteiro as RoteiroRow).id);
    } catch (err) {
      setRoteirosError(err instanceof Error ? err.message : 'Erro ao duplicar o roteiro.');
    }
  }

  const allRoteiroTags = useMemo(() => {
    const set = new Map<string, number>();
    roteiros.forEach((r) => (r.tags || []).forEach((t) => set.set(t, (set.get(t) || 0) + 1)));
    return Array.from(set.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [roteiros]);

  const filteredRoteiros = useMemo(() => {
    const q = roteiroSearch.trim().toLowerCase();
    const list = roteiros.filter((r) => {
      if (roteiroStatusFilter !== 'todos' && r.status !== roteiroStatusFilter) return false;
      if (roteiroTagFilter !== 'todas' && !(r.tags || []).some((t) => t.toLowerCase() === roteiroTagFilter.toLowerCase())) return false;
      if (q && !(r.titulo || '').toLowerCase().includes(q) && !(r.categoria || '').toLowerCase().includes(q) && !(r.conteudo || '').toLowerCase().includes(q) && !(r.tags || []).join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    if (roteiroSort === 'antigos') return [...list].sort((a, b) => new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime());
    if (roteiroSort === 'titulo') return [...list].sort((a, b) => a.titulo.localeCompare(b.titulo));
    return [...list].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  }, [roteiros, roteiroSearch, roteiroStatusFilter, roteiroTagFilter, roteiroSort]);

  // --- Recuperação de quem parou no meio do caminho ---

  const partialLeads = useMemo(
    () => leads.filter((l) => l.status === 'parcial' && l.whatsapp),
    [leads],
  );

  const recoverySummary = useMemo(() => {
    const statusOf = (l: RecoveryLead) => l.recovery_status || 'pendente';
    return {
      total: partialLeads.length,
      pendentes: partialLeads.filter((l) => statusOf(l) === 'pendente').length,
      chamados: partialLeads.filter((l) => statusOf(l) === 'chamado').length,
      responderam: partialLeads.filter((l) => statusOf(l) === 'respondeu').length,
      semResposta: partialLeads.filter((l) => statusOf(l) === 'sem_resposta').length,
    };
  }, [partialLeads]);

  const recoveryGroups = useMemo(() => {
    const visible = partialLeads.filter((l) => {
      const s = l.recovery_status || 'pendente';
      if (recoveryFilter === 'pendentes') return s === 'pendente';
      if (recoveryFilter === 'chamados') return s !== 'pendente';
      return true;
    });
    return RECOVERY_GROUPS.map((group) => ({
      group,
      leads: visible
        .filter((l) => recoveryGroupOf(l).id === group.id)
        .sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime()),
    }));
  }, [partialLeads, recoveryFilter]);

  async function markRecovery(l: RecoveryLead, status: 'pendente' | 'chamado' | 'respondeu' | 'sem_resposta') {
    setMarkingRecoveryId(l.session_id);
    setRecoveryError('');
    try {
      const res = await fetch('/api/leads/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-dashboard-password': password },
        body: JSON.stringify({ session_id: l.session_id, recovery_status: status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Não foi possível registrar o contato.');
      setLeads((prev) =>
        prev.map((x) =>
          x.session_id === l.session_id
            ? { ...x, recovery_status: data.lead.recovery_status, recovery_at: data.lead.recovery_at }
            : x,
        ),
      );
      const label = RECOVERY_STATUS_LABELS[status]?.label || status;
      setRecoveryNotice(`${firstName(l.nome) || 'Lead'} marcado como ${label}.`);
      window.setTimeout(() => setRecoveryNotice(''), 3500);
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : 'Erro ao registrar o contato.');
    } finally {
      setMarkingRecoveryId(null);
    }
  }

  if (!authed) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
        <h1 className="text-2xl font-bold text-neutral-900">Dashboard — Maria Ribeiro</h1>
        <p className="mt-2 text-sm text-neutral-600">Digite a senha do dashboard (variável DASHBOARD_PASSWORD na Vercel).</p>
        <form onSubmit={login} className="mt-6 space-y-3">
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha do dashboard" autoFocus className="w-full rounded-xl border border-neutral-300 px-4 py-3 outline-none focus:border-[#57A4A0]" />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={loading} className="w-full rounded-full bg-[#50BF41] py-3.5 font-bold uppercase text-white disabled:opacity-60">
            {loading ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-5 pb-32 pt-8 lg:flex-row lg:px-10 lg:pb-8">
      <aside className="fixed inset-x-0 bottom-0 z-40 shrink-0 px-3 pb-3 lg:static lg:w-60 lg:px-0 lg:pb-0">
        <div className="rounded-2xl border border-neutral-200 bg-white p-2 shadow-lg lg:sticky lg:top-8 lg:p-3 lg:shadow-none">
          <p className="hidden px-2 pb-2 text-xs font-bold uppercase tracking-wide text-neutral-500 lg:block">Maria Ribeiro</p>
          <nav className="flex gap-2 lg:flex-col" aria-label="Áreas do dashboard">
            <button
              type="button"
              onClick={() => openView('funil')}
              aria-pressed={view === 'funil'}
              className={`flex-1 rounded-xl px-2 py-2.5 text-center text-sm font-bold transition lg:flex-none lg:px-4 lg:py-3 lg:text-left ${view === 'funil' ? 'bg-[#57A4A0] text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}
            >
              Dashboard
              <span className={`hidden text-xs font-semibold lg:block ${view === 'funil' ? 'text-white/80' : 'text-neutral-500'}`}>Funil e leads</span>
            </button>
            <button
              type="button"
              onClick={() => openView('recuperacao')}
              aria-pressed={view === 'recuperacao'}
              className={`flex-1 rounded-xl px-2 py-2.5 text-center text-sm font-bold transition lg:flex-none lg:px-4 lg:py-3 lg:text-left ${view === 'recuperacao' ? 'bg-[#57A4A0] text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}
            >
              Recuperação
              <span className={`hidden text-xs font-semibold lg:block ${view === 'recuperacao' ? 'text-white/80' : 'text-neutral-500'}`}>
                Parou no meio{recoverySummary.pendentes ? ` · ${recoverySummary.pendentes} pendente${recoverySummary.pendentes > 1 ? 's' : ''}` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => openView('roteiros')}
              aria-pressed={view === 'roteiros'}
              className={`flex-1 rounded-xl px-2 py-2.5 text-center text-sm font-bold transition lg:flex-none lg:px-4 lg:py-3 lg:text-left ${view === 'roteiros' ? 'bg-[#57A4A0] text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}
            >
              Roteiros
              <span className={`hidden text-xs font-semibold lg:block ${view === 'roteiros' ? 'text-white/80' : 'text-neutral-500'}`}>
                Vídeos da Maria{roteirosLoaded ? ` · ${roteiros.length}` : ''}
              </span>
            </button>
          </nav>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
      {view === 'funil' && (
      <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Dashboard — Maria Ribeiro</h1>
          <p className="text-sm text-neutral-500">Leads, cliques e abandono por etapa do funil.</p>
        </div>
        <button onClick={exportCsv} className="rounded-full bg-[#57A4A0] px-5 py-2.5 font-semibold text-white">
          Exportar CSV ({filtered.length})
        </button>
      </div>

      {saleNotice && (
        <p className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800 ring-1 ring-green-200">{saleNotice}</p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ['Sim (prontos p/ investir)', kpis.sim, 'Quem completou dizendo Sim'],
          ['Parciais p/ recuperar', kpis.parciais, 'Pararam no meio, aba Recuperação'],
          ['Vendas fechadas', kpis.vendas, `Faturamento ${brl(kpis.faturamento)}`],
        ].map(([label, value, hint]) => (
          <div key={String(label)} className="rounded-2xl border border-neutral-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-neutral-500">{label}</p>
            <p className="mt-1 text-4xl font-bold text-neutral-900">{value}</p>
            <p className="mt-1 text-xs font-semibold text-neutral-500">{hint}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Visitas', kpis.visitas],
          ['Iniciados', kpis.iniciados],
          ['Completos', kpis.completos],
          ['Não', kpis.nao],
          ['Clicou no WhatsApp', kpis.whatsappClicks],
          ['Faturamento', brl(kpis.faturamento)],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-neutral-200 bg-white px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">{label}</p>
            <p className="mt-0.5 text-xl font-bold text-neutral-900">{value}</p>
          </div>
        ))}
      </div>

      <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-bold text-neutral-900">Funil por etapa</h2>
        <p className="mt-1 text-sm text-neutral-500">Quantas pessoas chegaram em cada etapa, e onde elas saem. A largura da barra é o número real.</p>
        <div className="mt-5 grid gap-8 lg:grid-cols-2">
          <div>
            <div className="space-y-2.5">
              {FUNNEL_STAGES.map((stage) => {
                const data = funnelById.get(stage.id);
                const value = data?.value ?? 0;
                const pct = data?.pct ?? 0;
                const selected = stageFilter === stage.id;
                const dimmed = stageFilter !== 'todas' && !selected;
                const highlight = stage.id === 'whatsapp' || stage.id === 'whatsapp_click';
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => selectStage(stage.id)}
                    aria-pressed={selected}
                    title={`${stage.label}: ${value} pessoas, ${pct}% das visitas. Clique para ver quem parou aqui.`}
                    className={`block w-full rounded-2xl border px-4 py-3 text-left shadow-sm transition hover:shadow ${highlight ? 'border-[#B4155A]/40 bg-[#B4155A]/5' : 'border-neutral-200 bg-white'} ${selected ? `ring-2 ${highlight ? 'ring-[#B4155A]' : 'ring-[#57A4A0]'}` : ''} ${dimmed ? 'opacity-50' : ''}`}
                  >
                    <span className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${highlight ? 'bg-[#B4155A]/10 text-[#B4155A]' : 'bg-[#57A4A0]/10 text-[#2F6F6B]'}`}>
                        <StageIcon stage={stage.id} />
                      </span>
                      <span className="min-w-0 flex-1 sm:w-40 sm:flex-none">
                        <span className="block truncate text-sm font-semibold text-neutral-800">{stage.label}</span>
                        {stage.id === 'whatsapp' && <span className="text-[11px] font-bold text-[#B4155A]">lead capturado</span>}
                        {stage.id === 'whatsapp_click' && <span className="text-[11px] font-bold text-[#B4155A]">mais quente</span>}
                      </span>
                      <span className={`w-12 shrink-0 text-sm font-bold ${highlight ? 'text-[#B4155A]' : 'text-[#2F6F6B]'}`}>{pct}%</span>
                      <span className="hidden min-w-0 flex-1 sm:block">
                        <span className={`block h-2.5 overflow-hidden rounded-full ${highlight ? 'bg-[#B4155A]/15' : 'bg-neutral-100'}`}>
                          <span className={`block h-full rounded-full transition-all ${highlight ? 'bg-[#B4155A]' : 'bg-[#57A4A0]'}`} style={{ width: `${value > 0 ? Math.max(pct, 3) : 0}%` }} />
                        </span>
                      </span>
                      <span className={`w-14 shrink-0 text-right text-base font-bold ${highlight ? 'text-[#B4155A]' : 'text-[#2F6F6B]'}`}>{value}</span>
                    </span>
                    <span className={`mt-2 block h-2.5 overflow-hidden rounded-full sm:hidden ${highlight ? 'bg-[#B4155A]/15' : 'bg-neutral-100'}`}>
                      <span className={`block h-full rounded-full transition-all ${highlight ? 'bg-[#B4155A]' : 'bg-[#57A4A0]'}`} style={{ width: `${value > 0 ? Math.max(pct, 3) : 0}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 border-t border-neutral-100 pt-3 text-sm text-neutral-600">
              De cada 100 visitas, <span className="font-bold text-neutral-900">{funnelById.get('whatsapp')?.pct ?? 0} deixam o WhatsApp</span> e{' '}
              <span className="font-bold text-neutral-900">{funnelById.get('investir')?.pct ?? 0} completam o formulário</span>.
              Clique num cartão para ver quem parou ali.
            </p>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#57A4A0]">Etapa selecionada</p>
                <h3 className="mt-1 text-base font-bold text-neutral-900">
                  {stageFilter === 'todas' ? 'Todas as etapas' : STAGE_FILTER_LABELS[stageFilter]}
                </h3>
                <p className="mt-1 text-sm text-neutral-600">
                  {stageFilter === 'todas'
                    ? `${stageLeads.length} ${stageLeads.length === 1 ? 'lead' : 'leads'} no total. Clique numa etapa do funil para ver só quem parou ali.`
                    : `${selectedFunnel?.value ?? 0} ${(selectedFunnel?.value ?? 0) === 1 ? 'pessoa chegou' : 'pessoas chegaram'} aqui · ${selectedFunnel?.pct ?? 0}% das visitas. ${selectedStage?.hint ?? ''}`}
                </p>
                {(stageFilter === 'whatsapp' || stageFilter === 'whatsapp_click') && (
                  <p className="mt-2 text-sm font-semibold text-green-700">Aqui já dá para entrar em contato com esse lead.</p>
                )}
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-neutral-900 ring-1 ring-neutral-200">
                {panelLeads.length} {panelLeads.length === 1 ? 'lead' : 'leads'}
              </span>
            </div>

            {stageLeads.length > 3 && (
              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  value={panelSearch}
                  onChange={(e) => {
                    setPanelSearch(e.target.value);
                    setPanelPage(1);
                  }}
                  placeholder="Buscar por nome ou telefone…"
                  className="min-w-40 flex-1 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm outline-none focus:border-[#57A4A0]"
                />
                <select
                  value={panelSort}
                  onChange={(e) => {
                    setPanelSort(e.target.value as 'recentes' | 'antigos' | 'nome');
                    setPanelPage(1);
                  }}
                  className="rounded-full border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#57A4A0]"
                  aria-label="Ordenar leads"
                >
                  <option value="recentes">Mais recentes</option>
                  <option value="antigos">Mais antigos</option>
                  <option value="nome">Nome A–Z</option>
                </select>
              </div>
            )}

            <div className="mt-3 space-y-2">
              {panelVisible.length === 0 && (
                <p className="rounded-xl bg-white px-3 py-4 text-center text-sm text-neutral-500 ring-1 ring-neutral-200">
                  Ninguém com nome e telefone parou aqui. Quem saiu nesta parte nem deixou contato.
                </p>
              )}
              {panelVisible.map((l) => {
                const expanded = expandedId === l.session_id;
                const msg = messages[l.session_id] ?? defaultMessage(l);
                const missing: string[] = [];
                if (l.status === 'parcial') {
                  if (!(l.objetivos || []).length) missing.push('Objetivos');
                  if (!(l.desafios || []).length) missing.push('Desafios');
                  if (!l.disposta_investir) missing.push('Sim ou Não');
                }
                return (
                  <div key={l.session_id} className="rounded-xl bg-white ring-1 ring-neutral-200">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : l.session_id)}
                      aria-expanded={expanded}
                      className="flex w-full items-center gap-3 px-3 py-3 text-left"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#57A4A0]/15 text-sm font-bold text-[#1E7A6E]">
                        {(l.nome || '?').trim().charAt(0).toUpperCase() || '?'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-neutral-900">{l.nome || '—'}</span>
                        <span className="block text-xs text-neutral-500">{l.whatsapp || '—'}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${
                          l.status === 'completo' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {l.status === 'completo' ? 'Completo' : 'Parcial'}
                      </span>
                      <span className="hidden shrink-0 text-xs text-neutral-500 sm:block">
                        {l.created_at ? new Date(l.created_at).toLocaleDateString('pt-BR') : '—'}
                      </span>
                      <span className="shrink-0 text-neutral-500">{expanded ? '▲' : '▼'}</span>
                    </button>
                    {expanded && (
                      <div className="border-t border-neutral-100 px-3 py-3">
                        <h4 className="text-sm font-bold text-neutral-900">Respostas do formulário</h4>
                        <div className="mt-2 space-y-1 text-sm text-neutral-700">
                          <p>
                            <span className="font-semibold">Objetivos:</span> {(l.objetivos || []).length ? l.objetivos.join(', ') : 'Ainda não respondeu'}
                          </p>
                          <p>
                            <span className="font-semibold">Desafios:</span> {(l.desafios || []).length ? l.desafios.join(', ') : 'Ainda não respondeu'}
                          </p>
                          <p>
                            <span className="font-semibold">Disposta a investir:</span>{' '}
                            {l.disposta_investir ? l.disposta_investir : 'Ainda não respondeu'}
                          </p>
                          {missing.length > 0 && (
                            <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-xs font-semibold text-amber-800">
                              Ainda falta responder: {missing.join(', ')}. Descubra isso na conversa.
                            </p>
                          )}
                        </div>
                        <div className="mt-3 rounded-xl bg-neutral-50 px-3 py-2.5 ring-1 ring-neutral-200">
                          {l.sale_status === 'vendido' ? (
                            <div>
                              <p className="text-sm font-bold text-green-800">
                                Venda fechada: {brl(l.sale_value)} · {l.sale_plan === 'trimestral' ? 'Trimestral' : l.sale_plan === 'semestral' ? 'Semestral' : l.sale_plan === 'anual' ? 'Anual' : 'Avulso'}
                                {l.sold_at ? ` · ${new Date(l.sold_at).toLocaleDateString('pt-BR')}` : ''}
                              </p>
                              <p className="mt-1 text-xs text-neutral-600">
                                {l.sale_capi_sent ? 'Purchase enviado para o Meta.' : 'Venda marcada, mas a Meta ainda não recebeu — reenvie abaixo.'}
                              </p>
                              {!l.sale_capi_sent && (
                                <button
                                  type="button"
                                  onClick={() => resendSale(l)}
                                  disabled={resendingId === l.session_id}
                                  className="mt-2 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 disabled:opacity-50"
                                >
                                  {resendingId === l.session_id ? 'Reenviando…' : 'Reenviar p/ Meta'}
                                </button>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openSale(l)}
                              className="rounded-full bg-[#57A4A0] px-4 py-2 text-sm font-bold text-white"
                            >
                              Venda fechada
                            </button>
                          )}
                        </div>
                        <h4 className="mt-4 text-sm font-bold text-neutral-900">Mensagem pronta de abordagem</h4>
                        <p className="mt-1 text-xs text-neutral-500">Edite como quiser. O texto vai sem nenhum emoji, para chegar certinho no WhatsApp.</p>
                        <textarea
                          value={msg}
                          onChange={(e) => setMessages((prev) => ({ ...prev, [l.session_id]: e.target.value }))}
                          rows={4}
                          className="mt-2 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-[#57A4A0]"
                        />
                        <div className="mt-2 flex flex-wrap gap-2">
                          {l.whatsapp ? (
                            <a
                              href={waLinkWithMessage(l.whatsapp, msg)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-full bg-[#50BF41] px-4 py-2 text-sm font-bold text-white"
                            >
                              Chamar no WhatsApp
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => copyMessage(l)}
                            className="rounded-full border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700"
                          >
                            {copiedId === l.session_id ? 'Copiado' : 'Copiar mensagem'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {panelTotalPages > 1 && (
              <div className="mt-3 flex items-center justify-between text-sm">
                <button
                  type="button"
                  disabled={panelPageSafe <= 1}
                  onClick={() => setPanelPage(panelPageSafe - 1)}
                  className="rounded-full border border-neutral-300 px-3 py-1.5 font-semibold text-neutral-700 disabled:opacity-40"
                >
                  Anterior
                </button>
                <span className="text-neutral-500">
                  Página {panelPageSafe} de {panelTotalPages}
                </span>
                <button
                  type="button"
                  disabled={panelPageSafe >= panelTotalPages}
                  onClick={() => setPanelPage(panelPageSafe + 1)}
                  className="rounded-full border border-neutral-300 px-3 py-1.5 font-semibold text-neutral-700 disabled:opacity-40"
                >
                  Próxima
                </button>
              </div>
            )}

            {(stageFilter === 'whatsapp' || stageFilter === 'whatsapp_click') && (
              <div className="mt-4 border-t border-neutral-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowPlaybook((v) => !v)}
                  aria-expanded={showPlaybook}
                  className="w-full rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-700"
                >
                  {showPlaybook ? 'Esconder roteiro da conversa' : 'Ver roteiro da conversa'}
                </button>
                {showPlaybook && (
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-neutral-700">
                    {PLAYBOOK.map((step) => (
                      <li key={step.title}>
                        <span className="font-semibold text-neutral-900">{step.title}.</span> {step.text}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          {(['todos', 'parciais', 'sim', 'nao'] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === f ? 'bg-[#57A4A0] text-white' : 'bg-neutral-100 text-neutral-700'}`}>
              {f === 'todos' ? 'Todos' : f === 'parciais' ? 'Parciais' : f === 'sim' ? 'Sim (prontos)' : 'Não'}
            </button>
          ))}
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome ou telefone…" className="ml-auto min-w-56 flex-1 rounded-full border border-neutral-300 px-4 py-2 text-sm outline-none focus:border-[#57A4A0] sm:flex-none" />
        </div>

        {stageFilter !== 'todas' && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-4">
            <span className="text-sm font-semibold text-neutral-700">Filtrando pela etapa do funil:</span>
            <button
              type="button"
              onClick={() => selectStage('todas')}
              className="rounded-full bg-[#57A4A0] px-3 py-1.5 text-xs font-bold text-white"
              title="Limpar filtro de etapa"
            >
              {STAGE_FILTER_LABELS[stageFilter]} ({stageCounts[stageFilter]}) ×
            </button>
            <span className="text-xs text-neutral-500">Clique em outra etapa do funil para trocar, ou no × para ver todos.</span>
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="max-h-[760px] space-y-2 overflow-y-auto pr-1">
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-neutral-500">
                Nenhum lead neste filtro ainda. Os parciais aparecem aqui assim que a pessoa informar nome + WhatsApp.
              </p>
            )}
            {filtered.slice(0, 100).map((l) => {
              const temp = leadTemperature(l);
              const selected = selectedLead?.session_id === l.session_id;
              const isNew = l.created_at ? Date.now() - new Date(l.created_at).getTime() < 24 * 3600000 : false;
              return (
                <div
                  key={l.id || l.session_id}
                  onClick={() => setSelectedLeadId(l.session_id)}
                  className={`cursor-pointer rounded-2xl border px-4 py-3 transition hover:shadow-sm ${selected ? 'border-[#57A4A0] bg-[#57A4A0]/5 ring-1 ring-[#57A4A0]' : 'border-neutral-200 bg-white'}`}
                  role="button"
                  aria-pressed={selected}
                >
                  <div className="flex items-center gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${l.lead_status === 'preparado' ? 'bg-[#B4155A]/10 text-[#B4155A]' : 'bg-[#57A4A0]/10 text-[#2F6F6B]'}`}>
                      {initials(l.nome)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-base font-bold text-neutral-900">{l.nome || 'Sem nome'}</span>
                        {isNew && <span className="rounded-full bg-[#B4155A] px-2 py-0.5 text-[11px] font-bold text-white">Novo</span>}
                        {l.lead_status === 'preparado' && <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800">Sim</span>}
                        {l.lead_status === 'nao_preparado' && <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-bold text-neutral-700">Não</span>}
                        {l.status === 'parcial' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Parcial</span>}
                        {l.sale_status === 'vendido' && <span className="rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-bold text-white">Vendido {brl(l.sale_value)}</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-neutral-500">
                        {(l.objetivos || []).length ? `Objetivo: ${(l.objetivos || []).join(', ')}` : `Parou em ${STEP_LABELS[l.last_step || ''] || l.last_step || '—'}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-xs font-semibold text-neutral-500">{timeAgo(l.created_at)}</span>
                      <span className="mt-1.5 block h-2 w-20 overflow-hidden rounded-full bg-neutral-100" title={`Temperatura: ${temp.label} (${temp.score})`}>
                        <span className="block h-full rounded-full" style={{ width: `${temp.score}%`, background: 'linear-gradient(90deg,#57A4A0,#F2C94C,#EB5757)' }} />
                      </span>
                      <span className="mt-0.5 block text-[11px] font-bold text-neutral-500">{temp.label}</span>
                    </span>
                  </div>
                </div>
              );
            })}
            {filtered.length > 100 && (
              <p className="py-2 text-center text-xs text-neutral-500">Mostrando os 100 primeiros de {filtered.length}. Use a busca ou os filtros para achar os demais.</p>
            )}
          </div>

          <aside className="h-fit rounded-2xl border border-neutral-200 bg-neutral-50 p-5 lg:sticky lg:top-8">
            {selectedLead ? (
              <>
                <div className="flex items-center gap-3">
                  <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold ${selectedLead.lead_status === 'preparado' ? 'bg-[#B4155A]/10 text-[#B4155A]' : 'bg-[#57A4A0]/10 text-[#2F6F6B]'}`}>
                    {initials(selectedLead.nome)}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-bold text-neutral-900">{selectedLead.nome || 'Sem nome'}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        if (navigator.clipboard && selectedLead.whatsapp) navigator.clipboard.writeText(selectedLead.whatsapp).catch(() => {});
                        setCopiedPhone(true);
                        window.setTimeout(() => setCopiedPhone(false), 2000);
                      }}
                      className="text-sm font-semibold text-neutral-600 hover:text-neutral-900"
                      title="Copiar telefone"
                    >
                      {selectedLead.whatsapp || '—'} {copiedPhone ? '· copiado' : '· copiar'}
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <p className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-neutral-500">
                    <span>Temperatura do lead</span>
                    <span className="text-neutral-800">{leadTemperature(selectedLead).label} · {leadTemperature(selectedLead).score}</span>
                  </p>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-neutral-200">
                    <div className="h-full rounded-full transition-all" style={{ width: `${leadTemperature(selectedLead).score}%`, background: 'linear-gradient(90deg,#57A4A0,#F2C94C,#EB5757)' }} />
                  </div>
                </div>

                <dl className="mt-4 space-y-2 text-sm text-neutral-700">
                  <div className="flex justify-between gap-3"><dt className="font-semibold text-neutral-500">Status</dt><dd className="font-bold text-neutral-900">{selectedLead.status === 'completo' ? `Completo · ${selectedLead.lead_status === 'preparado' ? 'Sim' : 'Não'}` : `Parcial · parou em ${STEP_LABELS[selectedLead.last_step || ''] || selectedLead.last_step || '—'}`}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="font-semibold text-neutral-500">Chegou</dt><dd className="font-semibold text-neutral-900">{selectedLead.created_at ? new Date(selectedLead.created_at).toLocaleString('pt-BR') : '—'}</dd></div>
                  {selectedLead.utm_content && <div className="flex justify-between gap-3"><dt className="font-semibold text-neutral-500">Anúncio</dt><dd className="text-right font-semibold text-neutral-900">{selectedLead.utm_content}</dd></div>}
                </dl>

                {(selectedLead.objetivos || []).length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-neutral-500">Objetivos</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(selectedLead.objetivos || []).map((o) => (
                        <span key={o} className="rounded-full bg-[#57A4A0]/10 px-2.5 py-1 text-xs font-semibold text-[#2F6F6B]">{o}</span>
                      ))}
                    </div>
                  </div>
                )}
                {(selectedLead.desafios || []).length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-neutral-500">Desafios</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(selectedLead.desafios || []).map((d) => (
                        <span key={d} className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">{d}</span>
                      ))}
                    </div>
                  </div>
                )}
                {[selectedLead.utm_source, selectedLead.utm_medium, selectedLead.utm_campaign].filter(Boolean).length > 0 && (
                  <p className="mt-3 break-words text-xs text-neutral-500">Origem: {[selectedLead.utm_source, selectedLead.utm_medium, selectedLead.utm_campaign].filter(Boolean).join(' / ')}</p>
                )}

                <label htmlFor="lead-message" className="mt-5 block text-sm font-semibold text-neutral-900">Mensagem pronta</label>
                <textarea
                  id="lead-message"
                  value={messages[selectedLead.session_id] ?? defaultMessage(selectedLead)}
                  onChange={(e) => setMessages((prev) => ({ ...prev, [selectedLead.session_id]: e.target.value }))}
                  rows={5}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm leading-relaxed outline-none focus:border-[#57A4A0]"
                />
                <div className="mt-3 space-y-2">
                  <a
                    href={waLinkWithMessage(selectedLead.whatsapp, messages[selectedLead.session_id] ?? defaultMessage(selectedLead))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-full bg-[#50BF41] py-3 text-center text-sm font-bold text-white"
                  >
                    Chamar no WhatsApp
                  </a>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => copyMessage(selectedLead)} className="flex-1 rounded-full border border-neutral-300 bg-white py-2.5 text-sm font-bold text-neutral-700">
                      {copiedId === selectedLead.session_id ? 'Copiado' : 'Copiar mensagem'}
                    </button>
                    {selectedLead.sale_status === 'vendido' ? (
                      <span className="flex flex-1 items-center justify-center rounded-full bg-green-100 py-2.5 text-sm font-bold text-green-800">
                        Vendido {brl(selectedLead.sale_value)}{!selectedLead.sale_capi_sent ? ' · Meta pendente' : ''}
                      </span>
                    ) : (
                      <button type="button" onClick={() => openSale(selectedLead)} className="flex-1 rounded-full bg-[#B4155A] py-2.5 text-sm font-bold text-white">
                        Venda fechada
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setDeleteTarget(selectedLead); setDeleteText(''); setDeleteError(''); }}
                      title="Excluir lead"
                      aria-label={`Excluir lead ${selectedLead.nome || selectedLead.whatsapp || ''}`}
                      className="rounded-full border border-red-200 bg-white px-3 py-2.5 text-red-600 hover:bg-red-50"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                        <path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6" /><path d="M14 11v6" />
                      </svg>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <p className="py-8 text-center text-sm text-neutral-500">Selecione um lead para ver os detalhes aqui.</p>
            )}
          </aside>
        </div>
      </section>
      </>
      )}

      {view === 'recuperacao' && (
      <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Recuperação — quem parou no meio</h1>
          <p className="text-sm text-neutral-500">Quem deixou o WhatsApp e não terminou o formulário, separado pela etapa em que parou. Comece pelos quentes.</p>
        </div>
      </div>

      {recoveryError && (
        <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200">{recoveryError}</p>
      )}
      {recoveryNotice && (
        <p className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800 ring-1 ring-green-200">{recoveryNotice}</p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ['Pararam no meio', recoverySummary.total],
          ['Pendentes', recoverySummary.pendentes],
          ['Chamados', recoverySummary.chamados],
          ['Responderam', recoverySummary.responderam],
          ['Sem resposta', recoverySummary.semResposta],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-neutral-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
            <p className="mt-1 text-3xl font-bold text-neutral-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {([
          ['pendentes', `Fila de pendentes (${recoverySummary.pendentes})`],
          ['chamados', `Já contatados (${recoverySummary.total - recoverySummary.pendentes})`],
          ['todos', `Todos (${recoverySummary.total})`],
        ] as const).map(([f, label]) => (
          <button
            key={f}
            type="button"
            onClick={() => setRecoveryFilter(f)}
            aria-pressed={recoveryFilter === f}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${recoveryFilter === f ? 'bg-[#57A4A0] text-white' : 'bg-white text-neutral-700 ring-1 ring-neutral-200'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {recoverySummary.total === 0 && (
        <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-neutral-700">Ninguém parou no meio do caminho ainda.</p>
          <p className="mt-1 text-sm text-neutral-500">Assim que alguém deixar o WhatsApp e não terminar o formulário, a pessoa aparece aqui, na etapa em que parou.</p>
        </section>
      )}

      {recoveryGroups.map(({ group, leads: groupLeads }) => (
        <section key={group.id} className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-neutral-900">{group.titulo}</h2>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${group.classes}`}>{group.temperatura}</span>
            <span className="text-sm font-semibold text-neutral-500">{groupLeads.length} {groupLeads.length === 1 ? 'pessoa' : 'pessoas'}</span>
          </div>
          <p className="mt-2 text-sm text-neutral-600">{group.leitura}</p>
          <p className="mt-1 text-sm text-neutral-600"><span className="font-bold text-neutral-800">Como abordar:</span> {group.estrategia}</p>

          <div className="mt-4 space-y-3">
            {groupLeads.length === 0 && (
              <p className="py-3 text-sm text-neutral-500">Ninguém nesta etapa {recoveryFilter === 'pendentes' ? 'aguardando contato' : 'neste filtro'}.</p>
            )}
            {groupLeads.map((l) => {
              const expanded = expandedRecoveryId === l.session_id;
              const status = l.recovery_status || 'pendente';
              const statusInfo = RECOVERY_STATUS_LABELS[status] || RECOVERY_STATUS_LABELS.pendente;
              const msg = recoveryMessages[l.session_id] ?? recoveryMessage(l);
              const followUpDue = status === 'chamado' && l.recovery_at && Date.now() - new Date(l.recovery_at).getTime() > 24 * 3600000;
              return (
                <article key={l.session_id} className={`rounded-2xl border bg-neutral-50 ${expanded ? 'border-[#57A4A0]/50 p-4' : 'border-neutral-200 px-4 py-3'}`}>
                  <button
                    type="button"
                    onClick={() => setExpandedRecoveryId(expanded ? null : l.session_id)}
                    className="flex w-full items-center gap-3 text-left"
                    aria-expanded={expanded}
                  >
                    <span className={`shrink-0 text-neutral-500 transition-transform ${expanded ? 'rotate-90' : ''}`} aria-hidden="true">›</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-bold text-neutral-900">{l.nome || 'Sem nome'} <span className="text-sm font-semibold text-neutral-500">{l.whatsapp}</span></span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                        <span className={`rounded-full px-2 py-0.5 font-bold ${statusInfo.classes}`}>{statusInfo.label}</span>
                        <span>parou {timeAgo(l.updated_at || l.created_at)}</span>
                        {(l.objetivos || []).length > 0 && <span>Objetivo: {(l.objetivos || []).join(', ')}</span>}
                        {followUpDue && <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">Toque gentil de 24h</span>}
                        {l.utm_content && <span>Anúncio: {l.utm_content}</span>}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-bold text-neutral-500">{expanded ? 'Reduzir' : 'Abordar'}</span>
                  </button>
                  {expanded && (
                    <div className="mt-4">
                      {((l.objetivos || []).length > 0 || (l.desafios || []).length > 0) && (
                        <div className="rounded-xl bg-white p-4 text-sm text-neutral-700 ring-1 ring-neutral-200">
                          {(l.objetivos || []).length > 0 && <p><span className="font-bold text-neutral-900">Objetivos:</span> {(l.objetivos || []).join('; ')}</p>}
                          {(l.desafios || []).length > 0 && <p className="mt-1"><span className="font-bold text-neutral-900">Desafios:</span> {(l.desafios || []).join('; ')}</p>}
                        </div>
                      )}
                      <label htmlFor={`recovery-msg-${l.session_id}`} className="mt-4 block text-sm font-semibold text-neutral-900">Mensagem pronta para esta etapa</label>
                      <textarea
                        id={`recovery-msg-${l.session_id}`}
                        value={msg}
                        onChange={(e) => setRecoveryMessages((prev) => ({ ...prev, [l.session_id]: e.target.value }))}
                        rows={5}
                        className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm leading-relaxed outline-none focus:border-[#57A4A0]"
                      />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <a
                          href={waLinkWithMessage(l.whatsapp, msg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => { if (status === 'pendente') void markRecovery(l, 'chamado'); }}
                          className="rounded-full bg-[#50BF41] px-4 py-2 text-sm font-bold text-white"
                        >
                          Chamar no WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard) navigator.clipboard.writeText(msg).catch(() => {});
                            setCopiedRecoveryId(l.session_id);
                            window.setTimeout(() => setCopiedRecoveryId((cur) => (cur === l.session_id ? null : cur)), 2000);
                          }}
                          className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-700"
                        >
                          {copiedRecoveryId === l.session_id ? 'Copiado' : 'Copiar mensagem'}
                        </button>
                        {status !== 'respondeu' && (
                          <button type="button" disabled={markingRecoveryId === l.session_id} onClick={() => markRecovery(l, 'respondeu')} className="rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-800 disabled:opacity-40">
                            Respondeu
                          </button>
                        )}
                        {status !== 'sem_resposta' && status !== 'pendente' && (
                          <button type="button" disabled={markingRecoveryId === l.session_id} onClick={() => markRecovery(l, 'sem_resposta')} className="rounded-full bg-amber-100 px-4 py-2 text-sm font-bold text-amber-800 disabled:opacity-40">
                            Sem resposta
                          </button>
                        )}
                        {status !== 'pendente' && (
                          <button type="button" disabled={markingRecoveryId === l.session_id} onClick={() => markRecovery(l, 'pendente')} className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-700 disabled:opacity-40">
                            Voltar p/ pendente
                          </button>
                        )}
                      </div>
                      {l.recovery_at && status !== 'pendente' && (
                        <p className="mt-2 text-xs text-neutral-500">Último contato registrado {timeAgo(l.recovery_at)}.</p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}
      </>
      )}

      {view === 'roteiros' && (
      <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Roteiros — Maria Ribeiro</h1>
          <p className="text-sm text-neutral-500">Roteiros de vídeo da Maria, organizados por status.</p>
        </div>
        <button type="button" onClick={openNewRoteiro} className="rounded-full bg-[#57A4A0] px-5 py-2.5 font-semibold text-white">
          Novo roteiro
        </button>
      </div>

      {roteirosError && (
        <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200">{roteirosError}</p>
      )}

      <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          {(['todos', 'ideia', 'pronto', 'gravado', 'postado'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setRoteiroStatusFilter(f)}
              aria-pressed={roteiroStatusFilter === f}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${roteiroStatusFilter === f ? 'bg-[#57A4A0] text-white' : 'bg-neutral-100 text-neutral-700'}`}
            >
              {f === 'todos' ? `Todos (${roteiros.length})` : `${roteiroStatusLabel(f)} (${roteiros.filter((r) => r.status === f).length})`}
            </button>
          ))}
          <input
            value={roteiroSearch}
            onChange={(e) => setRoteiroSearch(e.target.value)}
            placeholder="Buscar roteiro…"
            className="ml-auto min-w-56 flex-1 rounded-full border border-neutral-300 px-4 py-2 text-sm outline-none focus:border-[#57A4A0] sm:flex-none"
          />
          <select
            value={roteiroSort}
            onChange={(e) => setRoteiroSort(e.target.value as 'recentes' | 'antigos' | 'titulo')}
            aria-label="Ordenar roteiros"
            className="rounded-full border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-700 outline-none focus:border-[#57A4A0]"
          >
            <option value="recentes">Mais recentes</option>
            <option value="antigos">Mais antigos</option>
            <option value="titulo">Título A–Z</option>
          </select>
        </div>

        {allRoteiroTags.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-neutral-500">Tags</span>
            <button
              type="button"
              onClick={() => setRoteiroTagFilter('todas')}
              aria-pressed={roteiroTagFilter === 'todas'}
              className={`rounded-full px-3 py-1 text-xs font-bold ${roteiroTagFilter === 'todas' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700'}`}
            >
              Todas
            </button>
            {allRoteiroTags.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                onClick={() => setRoteiroTagFilter(roteiroTagFilter === tag ? 'todas' : tag)}
                aria-pressed={roteiroTagFilter === tag}
                className={`rounded-full px-3 py-1 text-xs font-bold ${roteiroTagFilter === tag ? 'bg-[#57A4A0] text-white' : 'bg-[#57A4A0]/10 text-[#2F6F6B]'}`}
              >
                {tag} ({count})
              </button>
            ))}
            {expandedRoteiroId && (
              <button
                type="button"
                onClick={() => setExpandedRoteiroId(null)}
                className="ml-auto rounded-full border border-neutral-300 px-3 py-1 text-xs font-bold text-neutral-700"
              >
                Reduzir aberto
              </button>
            )}
          </div>
        )}

        <div className="mt-5 space-y-3">
          {roteirosLoading && <p className="py-6 text-center text-sm text-neutral-500">Carregando roteiros…</p>}
          {!roteirosLoading && filteredRoteiros.length === 0 && (
            <div className="py-8 text-center">
              <p className="text-sm font-semibold text-neutral-700">
                {roteiros.length === 0 ? 'Nenhum roteiro ainda.' : 'Nenhum roteiro neste filtro.'}
              </p>
              <p className="mt-1 text-sm text-neutral-500">
                {roteiros.length === 0 ? 'Clique em Novo roteiro para guardar o primeiro roteiro da Maria aqui.' : 'Tente outro status ou outra busca.'}
              </p>
            </div>
          )}
          {filteredRoteiros.map((r) => {
            const expanded = expandedRoteiroId === r.id;
            const speech = roteiroSpeechTime(r.conteudo);
            return (
              <article key={r.id} className={`rounded-2xl border bg-neutral-50 ${expanded ? 'border-[#57A4A0]/40 p-4' : 'border-neutral-200 px-4 py-3'}`}>
                <button
                  type="button"
                  onClick={() => setExpandedRoteiroId(expanded ? null : r.id)}
                  className="flex w-full items-center gap-3 text-left"
                  aria-expanded={expanded}
                  title={expanded ? 'Clique para reduzir' : 'Clique para expandir'}
                >
                  <span className={`shrink-0 text-neutral-500 transition-transform ${expanded ? 'rotate-90' : ''}`} aria-hidden="true">›</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold text-neutral-900">{r.titulo}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                      <span className={`rounded-full px-2 py-0.5 font-bold ${roteiroStatusClasses(r.status)}`}>{roteiroStatusLabel(r.status)}</span>
                      {r.categoria && <span className="rounded-full bg-white px-2 py-0.5 font-semibold ring-1 ring-neutral-200">{r.categoria}</span>}
                      {(r.tags || []).map((tag) => (
                        <span key={tag} className="rounded-full bg-[#57A4A0]/10 px-2 py-0.5 font-bold text-[#2F6F6B]">{tag}</span>
                      ))}
                      {speech && <span>{speech}</span>}
                      <span>{new Date(r.updated_at || r.created_at).toLocaleDateString('pt-BR')}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-neutral-500">{expanded ? 'Reduzir' : 'Expandir'}</span>
                </button>
                {expanded && (
                  <>
                    <div className="mt-4 whitespace-pre-wrap rounded-xl bg-white p-4 text-sm leading-relaxed text-neutral-800 ring-1 ring-neutral-200">
                      {r.conteudo || 'Sem texto ainda. Clique em Editar para escrever o roteiro.'}
                    </div>
                    {r.link && (
                      <p className="mt-3 text-sm">
                        <a href={r.link} target="_blank" rel="noopener noreferrer" className="font-bold text-[#57A4A0] underline">
                          Ver post publicado
                        </a>
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => copyRoteiro(r)} className="rounded-full bg-[#57A4A0] px-3 py-1.5 text-xs font-bold text-white">
                        {copiedRoteiroId === r.id ? 'Copiado' : 'Copiar'}
                      </button>
                      <button type="button" onClick={() => openEditRoteiro(r)} className="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700">
                        Editar
                      </button>
                      <button type="button" onClick={() => duplicateRoteiro(r)} className="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700">
                        Duplicar
                      </button>
                      <button type="button" onClick={() => setRoteiroDeleteTarget(r)} className="rounded-full border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-600">
                        Excluir
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </section>
      </>
      )}
      </div>

      {roteiroEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 py-6">
          <div className="max-h-full w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={editingRoteiroId ? 'Editar roteiro' : 'Novo roteiro'}>
            <h3 className="text-lg font-bold text-neutral-900">{editingRoteiroId ? 'Editar roteiro' : 'Novo roteiro'}</h3>
            <label htmlFor="roteiro-titulo" className="mt-4 block text-sm font-semibold text-neutral-900">Título</label>
            <input
              id="roteiro-titulo"
              value={roteiroTitulo}
              onChange={(e) => setRoteiroTitulo(e.target.value)}
              placeholder="Ex.: 3 erros que travam o emagrecimento"
              autoFocus
              className="mt-1 w-full rounded-xl border border-neutral-300 px-4 py-2.5 text-sm outline-none focus:border-[#57A4A0]"
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="roteiro-categoria" className="block text-sm font-semibold text-neutral-900">Categoria / tema</label>
                <input
                  id="roteiro-categoria"
                  value={roteiroCategoria}
                  onChange={(e) => setRoteiroCategoria(e.target.value)}
                  placeholder="Ex.: Emagrecimento, Intestino…"
                  className="mt-1 w-full rounded-xl border border-neutral-300 px-4 py-2.5 text-sm outline-none focus:border-[#57A4A0]"
                />
              </div>
              <div>
                <label htmlFor="roteiro-status" className="block text-sm font-semibold text-neutral-900">Status</label>
                <select
                  id="roteiro-status"
                  value={roteiroStatus}
                  onChange={(e) => setRoteiroStatus(e.target.value as RoteiroStatus)}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#57A4A0]"
                >
                  {ROTEIRO_STATUS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <label htmlFor="roteiro-tags" className="mt-4 block text-sm font-semibold text-neutral-900">Tags</label>
            <input
              id="roteiro-tags"
              value={roteiroTags}
              onChange={(e) => setRoteiroTags(e.target.value)}
              placeholder="Ex.: Remarketing, Orgânico (separe por vírgula)"
              className="mt-1 w-full rounded-xl border border-neutral-300 px-4 py-2.5 text-sm outline-none focus:border-[#57A4A0]"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {ROTEIRO_QUICK_TAGS.map((tag) => {
                const active = roteiroTags.split(',').map((t) => t.trim().toLowerCase()).includes(tag.toLowerCase());
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleQuickTag(tag)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${active ? 'bg-[#57A4A0] text-white' : 'bg-[#57A4A0]/10 text-[#2F6F6B]'}`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <label htmlFor="roteiro-conteudo" className="mt-4 block text-sm font-semibold text-neutral-900">Roteiro</label>
            <textarea
              id="roteiro-conteudo"
              value={roteiroConteudo}
              onChange={(e) => setRoteiroConteudo(e.target.value)}
              placeholder="Cole ou escreva o roteiro completo aqui: gancho, desenvolvimento e chamada final."
              rows={14}
              className="mt-1 w-full rounded-xl border border-neutral-300 px-4 py-3 text-sm leading-relaxed outline-none focus:border-[#57A4A0]"
            />
            {roteiroSpeechTime(roteiroConteudo) && (
              <p className="mt-1 text-xs font-semibold text-neutral-500">{roteiroSpeechTime(roteiroConteudo)}</p>
            )}
            <label htmlFor="roteiro-link" className="mt-4 block text-sm font-semibold text-neutral-900">Link do post publicado</label>
            <input
              id="roteiro-link"
              value={roteiroLink}
              onChange={(e) => setRoteiroLink(e.target.value)}
              placeholder="Cole aqui o link do Instagram quando postar (opcional)"
              className="mt-1 w-full rounded-xl border border-neutral-300 px-4 py-2.5 text-sm outline-none focus:border-[#57A4A0]"
            />
            {roteiroSaveError && <p className="mt-2 text-sm text-red-600">{roteiroSaveError}</p>}
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setRoteiroEditorOpen(false)} className="flex-1 rounded-full border border-neutral-300 py-2.5 font-semibold text-neutral-700">
                Cancelar
              </button>
              <button type="button" onClick={saveRoteiro} disabled={roteiroSaving} className="flex-1 rounded-full bg-[#57A4A0] py-2.5 font-bold text-white disabled:opacity-40">
                {roteiroSaving ? 'Salvando…' : 'Salvar roteiro'}
              </button>
            </div>
          </div>
        </div>
      )}

      {roteiroDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={() => setRoteiroDeleteTarget(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Excluir roteiro">
            <h3 className="text-lg font-bold text-neutral-900">Excluir roteiro?</h3>
            <p className="mt-2 text-sm text-neutral-700">“{roteiroDeleteTarget.titulo}” vai ser apagado do dashboard. Não dá para desfazer.</p>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setRoteiroDeleteTarget(null)} className="flex-1 rounded-full border border-neutral-300 py-2.5 font-semibold text-neutral-700">
                Cancelar
              </button>
              <button type="button" onClick={confirmDeleteRoteiro} disabled={roteiroDeleting} className="flex-1 rounded-full bg-red-600 py-2.5 font-bold text-white disabled:opacity-40">
                {roteiroDeleting ? 'Excluindo…' : 'Excluir roteiro'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={() => { setDeleteTarget(null); setDeleteText(''); }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Excluir lead">
            <h3 className="text-lg font-bold text-neutral-900">Excluir lead?</h3>
            <p className="mt-2 text-sm text-neutral-700">Deseja realmente excluir esse lead?</p>
            <p className="mt-2 rounded-xl bg-neutral-100 px-3 py-2 text-sm font-semibold text-neutral-900">
              {deleteTarget.nome || '—'} · {deleteTarget.whatsapp || '—'}
            </p>
            <p className="mt-2 text-xs text-neutral-500">Essa ação apaga o lead e os eventos dele, e não pode ser desfeita.</p>
            <label htmlFor="delete-confirm" className="mt-4 block text-sm font-semibold text-neutral-900">
              Digite EXCLUIR para confirmar
            </label>
            <input
              id="delete-confirm"
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              placeholder="EXCLUIR"
              autoFocus
              className="mt-1 w-full rounded-xl border border-neutral-300 px-4 py-2.5 text-sm uppercase outline-none focus:border-red-400"
            />
            {deleteError && <p className="mt-2 text-sm text-red-600">{deleteError}</p>}
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => { setDeleteTarget(null); setDeleteText(''); }}
                className="flex-1 rounded-full border border-neutral-300 py-2.5 font-semibold text-neutral-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleteText.trim().toUpperCase() !== 'EXCLUIR' || deleting}
                className="flex-1 rounded-full bg-red-600 py-2.5 font-bold text-white disabled:opacity-40"
              >
                {deleting ? 'Excluindo…' : 'Excluir lead'}
              </button>
            </div>
          </div>
        </div>
      )}
      {saleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={() => { setSaleTarget(null); setSaleError(''); }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Marcar venda fechada">
            <h3 className="text-lg font-bold text-neutral-900">Venda fechada?</h3>
            <p className="mt-2 text-sm text-neutral-700">
              {saleTarget.nome || '—'} · {saleTarget.whatsapp || '—'}
            </p>
            <p className="mt-2 text-xs text-neutral-500">
              Ao confirmar, a venda fica gravada no dashboard e um evento Purchase com o valor vai para o Meta, atribuído ao anúncio que trouxe esse lead. O evento principal da campanha continua sendo o Lead.
            </p>
            <p className="mt-4 text-sm font-semibold text-neutral-900">Plano fechado</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {SALE_PLANS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pickSalePlan(p.id)}
                  aria-pressed={salePlan === p.id}
                  className={`rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition ${salePlan === p.id ? 'border-[#57A4A0] bg-[#57A4A0]/10 text-[#57A4A0]' : 'border-neutral-300 bg-white text-neutral-700 hover:border-[#57A4A0]'}`}
                >
                  {p.label}
                  <span className="hidden text-xs font-semibold lg:block text-neutral-500">{p.value != null ? brl(p.value) : 'Valor à parte'}</span>
                </button>
              ))}
            </div>
            <label htmlFor="sale-value" className="mt-4 block text-sm font-semibold text-neutral-900">
              Valor da venda (R$)
            </label>
            <input
              id="sale-value"
              value={saleValue}
              onChange={(e) => setSaleValue(e.target.value.replace(/[^0-9.,]/g, ''))}
              inputMode="decimal"
              placeholder="960"
              className="mt-1 w-full rounded-xl border border-neutral-300 px-4 py-2.5 text-sm outline-none focus:border-[#57A4A0]"
            />
            {saleError && <p className="mt-2 text-sm text-red-600">{saleError}</p>}
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => { setSaleTarget(null); setSaleError(''); }} className="flex-1 rounded-full border border-neutral-300 py-2.5 font-semibold text-neutral-700">
                Cancelar
              </button>
              <button type="button" onClick={confirmSale} disabled={saleSaving} className="flex-1 rounded-full bg-[#50BF41] py-2.5 font-bold text-white disabled:opacity-40">
                {saleSaving ? 'Enviando…' : 'Confirmar venda'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
