'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DESAFIOS, LOGO_URL, OBJETIVOS, VIP_GROUP_URL, buildWhatsAppUrl } from '@/lib/config';
import { loadPixel, trackLead, trackViewContent, trackWhatsAppClick } from '@/lib/pixel';
import { getAttribution, getOrCreateSessionId, isValidBrazilianPhone, leadCode, maskPhone, phoneDigits } from '@/lib/utils';

type Step = 'intro' | 'nome' | 'whatsapp' | 'objetivos' | 'desafios' | 'investir' | 'final';

const STEP_ORDER: Step[] = ['nome', 'whatsapp', 'objetivos', 'desafios', 'investir'];
const STEP_LABEL: Record<string, string> = {
  intro: 'intro',
  nome: 'nome',
  whatsapp: 'whatsapp',
  objetivos: 'objetivos',
  desafios: 'desafios',
  investir: 'investir',
  final: 'final',
};

export default function Home() {
  const [step, setStep] = useState<Step>('intro');
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [objetivos, setObjetivos] = useState<string[]>([]);
  const [desafios, setDesafios] = useState<string[]>([]);
  const [investir, setInvestir] = useState<'Sim' | 'Não' | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [logoSrc, setLogoSrc] = useState('/logo.png');
  const sessionRef = useRef('');
  const attributionRef = useRef<Record<string, string | null>>({});
  const viewedRef = useRef(false);
  // Travas anti-duplicata por sessão: LeadParcial e Lead só disparam uma
  // vez, mesmo que o usuário volte e avance de novo na mesma sessão.
  const parcialSentRef = useRef(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    sessionRef.current = getOrCreateSessionId();
    attributionRef.current = getAttribution();
    loadPixel();
    if (!viewedRef.current) {
      viewedRef.current = true;
      trackViewContent();
      void sendEvent('ViewContent', 'intro');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mesmo event_id no Pixel (navegador) e na CAPI (servidor): a Meta
  // deduplica os dois envios por (event_name, event_id).
  function newEventId() {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `evt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function getCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  }

  async function sendEvent(
    eventName: string,
    stepName: string,
    extra?: { eventId?: string; phone?: string | null; nome?: string | null; lead_status?: string | null },
  ) {
    try {
      // keepalive: o envio continua mesmo se a página navegar para fora
      // (caso do clique no WhatsApp) ou o usuário fechar a aba.
      await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          session_id: sessionRef.current,
          event_name: eventName,
          step: stepName,
          event_id: extra?.eventId ?? null,
          phone: extra?.phone ?? null,
          nome: extra?.nome ?? null,
          lead_status: extra?.lead_status ?? null,
          fbclid: attributionRef.current.fbclid ?? null,
          fbp: getCookie('_fbp'),
          fbc: getCookie('_fbc'),
        }),
      });
    } catch {
      // Evento de funil é secundário: nunca pode quebrar o formulário.
    }
  }

  // Salvamento progressivo: cria o lead parcial na Q2 e atualiza o mesmo
  // registro (session_id) a cada etapa. Sem Supabase, guarda em localStorage.
  const saveLead = useCallback(
    async (overrides: Partial<{ nome: string; whatsapp: string; objetivos: string[]; desafios: string[]; disposta_investir: string; status: 'parcial' | 'completo'; lead_status: 'preparado' | 'nao_preparado' | null; last_step: string; whatsapp_clicked: boolean }>) => {
      const payload = {
        session_id: sessionRef.current,
        nome,
        whatsapp: whatsapp ? `+55 ${phoneDigits(whatsapp)}` : null,
        objetivos,
        desafios,
        disposta_investir: investir,
        status: 'parcial' as const,
        lead_status: null as 'preparado' | 'nao_preparado' | null,
        last_step: STEP_LABEL[step],
        ...attributionRef.current,
        // Fase 1: guarda fbp/fbc no lead. Sem eles, a venda marcada dias
        // depois no dashboard não atribui ao clique do anúncio.
        fbp: getCookie('_fbp'),
        fbc: getCookie('_fbc'),
        ...overrides,
      };
      try {
        localStorage.setItem('nmr-lead-local', JSON.stringify({ ...payload, savedAt: new Date().toISOString() }));
      } catch {
        // localStorage indisponível: segue para a API mesmo assim.
      }
      try {
        await fetch('/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          body: JSON.stringify(payload),
        });
      } catch {
        // Sem rede/Supabase o formulário continua; o dado fica no localStorage.
      }
    },
    [nome, whatsapp, objetivos, desafios, investir, step]
  );

  function goTo(next: Step) {
    setError('');
    setStep(next);
    // FormStep vai só para o Supabase/dashboard (sendEvent), não para a Meta.
    void sendEvent('FormStep', STEP_LABEL[next]);
  }

  function toggle(list: string[], value: string, set: (v: string[]) => void) {
    set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  async function handleSubmit() {
    if (!investir) {
      setError('Escolha Sim ou Não para continuar.');
      return;
    }
    // Trava de reenvio: um Lead por sessão, mesmo com duplo clique.
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    const isSim = investir === 'Sim';
    await saveLead({
      status: 'completo',
      lead_status: isSim ? 'preparado' : 'nao_preparado',
      last_step: 'investir',
      disposta_investir: investir,
    });
    const leadEventId = newEventId();
    const qualifiedEventId = newEventId();
    const phone = whatsapp ? `+55 ${phoneDigits(whatsapp)}` : null;
    trackLead({ content_name: 'Formulario completo', lead_status: isSim ? 'preparado' : 'nao_preparado' }, leadEventId);
    // LeadQualificado vai só para o Supabase/dashboard (sendEvent abaixo),
    // não para a Meta: o Lead acima já leva lead_status=preparado no Sim.
    // Fire-and-forget de propósito: a tela final aparece na hora, sem
    // esperar o servidor falar com a Meta. O envio continua em segundo
    // plano (keepalive) e o evento do navegador já foi disparado acima.
    void sendEvent('Lead', 'investir', { eventId: leadEventId, phone, nome, lead_status: isSim ? 'preparado' : 'nao_preparado' });
    if (isSim) void sendEvent('LeadQualificado', 'investir', { eventId: qualifiedEventId, phone, nome, lead_status: 'preparado' });
    setSubmitting(false);
    setStep('final');
  }

  async function handleWhatsAppClick() {
    const waEventId = newEventId();
    const phone = whatsapp ? `+55 ${phoneDigits(whatsapp)}` : null;
    trackWhatsAppClick(undefined, waEventId);
    // Fire-and-forget + keepalive: o link <a> navega para o WhatsApp
    // imediatamente e NÃO pode esperar a resposta do servidor, senão o
    // envio era cortado pela navegação. O saveLead também vai em
    // segundo plano pelo mesmo motivo.
    void sendEvent('WhatsAppClick', 'final', { eventId: waEventId, phone, nome });
    void saveLead({ whatsapp_clicked: true, status: 'completo', lead_status: 'preparado', last_step: 'investir' });
    // A navegação é feita pelo próprio link <a>, não por window.open,
    // para não ser bloqueada como pop-up.
  }

  const progress = step === 'intro' ? 0 : step === 'final' ? 100 : ((STEP_ORDER.indexOf(step) + 1) / STEP_ORDER.length) * 100;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col items-center px-5 py-4">
      <img src={logoSrc} onError={() => setLogoSrc(LOGO_URL)} alt="Maria Ribeiro Nutricionista" className="h-[200px] w-auto max-w-full object-contain" />

      {/* Barra de progresso */}
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-neutral-200" aria-label="Progresso do formulário">
        <div className="h-full rounded-full bg-[#57A4A0] transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>

      {step !== 'intro' && (
        <button onClick={() => goTo('intro')} className="mt-4 self-start text-sm font-bold text-[#57A4A0]">
          ← Voltar ao início
        </button>
      )}

      <div className="mt-6 w-full">
        {step === 'intro' && (
          <section className="text-left">
            <h1 className="text-2xl font-bold leading-snug text-neutral-900 sm:text-3xl">
              Você já tentou de tudo pra emagrecer, mas sente que nada realmente funciona?
            </h1>
            <p className="mt-4 italic text-neutral-600">Talvez o problema não seja você… e sim a dieta que não combina com a sua rotina.</p>
            <p className="mt-4 text-neutral-700">
              Com meu método de acompanhamento personalizado, já ajudei milhares de mulheres a emagrecerem de forma leve, sem culpa e sem abrir mão dos alimentos que amam.
            </p>
            <p className="mt-4 text-neutral-700">
              Aqui não existe terrorismo nutricional, existe estratégia, acolhimento e resultados reais. Nada de dietas malucas, cardápios genéricos ou promessas que não duram.
            </p>
            <p className="mt-4 text-neutral-700">Responda as perguntas abaixo (leva só 1 minutinho!) e, em seguida, vamos conversar pelo WhatsApp pra entender o melhor caminho pra você.</p>
            <button onClick={() => goTo('nome')} className="mt-8 w-full rounded-full bg-[#50BF41] py-4 text-base font-bold uppercase tracking-wide text-white transition hover:brightness-95">
              Avançar
            </button>
          </section>
        )}

        {step === 'nome' && (
          <section>
            <label htmlFor="nome" className="text-xl font-bold text-neutral-900">
              Qual é o seu nome? <span className="text-red-600">*</span>
            </label>
            <input
              id="nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome completo"
              autoFocus
              className="mt-4 w-full rounded-xl border border-neutral-300 px-4 py-3 text-base outline-none focus:border-[#57A4A0] focus:ring-2 focus:ring-[#57A4A0]/30"
            />
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex gap-3">
              <button onClick={() => goTo('intro')} className="rounded-full border border-neutral-300 px-5 py-3.5 font-semibold text-neutral-600">
                Voltar
              </button>
              <button
                onClick={() => (nome.trim() ? goTo('whatsapp') : setError('Informe o seu nome para continuar.'))}
                className="flex-1 rounded-full bg-[#50BF41] py-3.5 font-bold uppercase text-white"
              >
                Responder
              </button>
            </div>
          </section>
        )}

        {step === 'whatsapp' && (
          <section>
            <label htmlFor="whatsapp" className="text-xl font-bold text-neutral-900">
              Qual é o seu WhatsApp? <span className="text-red-600">*</span>
            </label>
            <div className="mt-4 flex items-center gap-2">
              <span className="rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-3 font-semibold text-neutral-700">+55</span>
              <input
                id="whatsapp"
                value={whatsapp}
                onChange={(e) => setWhatsapp(maskPhone(e.target.value))}
                placeholder="(00) 00000-0000"
                inputMode="tel"
                autoComplete="tel"
                autoFocus
                className="w-full rounded-xl border border-neutral-300 px-4 py-3 text-base outline-none focus:border-[#57A4A0] focus:ring-2 focus:ring-[#57A4A0]/30"
              />
            </div>
            <p className="mt-2 text-sm text-neutral-500">Número brasileiro, com DDD. A partir daqui seus dados já ficam salvos.</p>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex gap-3">
              <button onClick={() => goTo('nome')} className="rounded-full border border-neutral-300 px-5 py-3.5 font-semibold text-neutral-600">
                Voltar
              </button>
              <button
                onClick={async () => {
                  if (!isValidBrazilianPhone(whatsapp)) {
                    setError('Informe um celular brasileiro válido, com DDD e o 9 na frente. Ex.: (21) 99999-9999.');
                    return;
                  }
                  // Ponto-chave do salvamento progressivo: a partir daqui
                  // o lead já existe no banco, mesmo que abandone depois.
                  await saveLead({ last_step: 'whatsapp', status: 'parcial' });
                  // LeadParcial vai só para o Supabase/dashboard (sendEvent
                  // abaixo), não para a Meta — é diagnóstico de funil.
                  // Só uma vez por sessão: se o usuário voltar e avançar
                  // de novo, não dispara outro evento.
                  if (!parcialSentRef.current) {
                    parcialSentRef.current = true;
                    const parcialEventId = newEventId();
                    const phone = `+55 ${phoneDigits(whatsapp)}`;
                    void sendEvent('LeadParcial', 'whatsapp', { eventId: parcialEventId, phone, nome });
                  }
                  goTo('objetivos');
                }}
                className="flex-1 rounded-full bg-[#50BF41] py-3.5 font-bold uppercase text-white"
              >
                Responder
              </button>
            </div>
          </section>
        )}

        {step === 'objetivos' && (
          <section>
            <h2 className="text-xl font-bold text-neutral-900">
              Quais são seus objetivos ao procurar por minha consulta? <span className="text-red-600">*</span>
            </h2>
            <p className="mt-1 text-sm text-neutral-500">Você pode marcar mais de uma opção.</p>
            <div className="mt-4 space-y-2">
              {OBJETIVOS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggle(objetivos, opt, setObjetivos)}
                  aria-pressed={objetivos.includes(opt)}
                  className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${objetivos.includes(opt) ? 'border-[#57A4A0] bg-[#57A4A0]/10 text-neutral-900' : 'border-neutral-300 bg-white text-neutral-700 hover:border-[#57A4A0]'}`}
                >
                  <span className="mr-2 inline-block h-4 w-4 rounded border border-current align-middle" style={{ background: objetivos.includes(opt) ? '#57A4A0' : 'transparent' }} />
                  {opt}
                </button>
              ))}
            </div>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex gap-3">
              <button onClick={() => goTo('whatsapp')} className="rounded-full border border-neutral-300 px-5 py-3.5 font-semibold text-neutral-600">
                Voltar
              </button>
              <button
                onClick={async () => {
                  if (objetivos.length < 1) return setError('Escolha pelo menos uma opção.');
                  await saveLead({ last_step: 'objetivos' });
                  goTo('desafios');
                }}
                className="flex-1 rounded-full bg-[#50BF41] py-3.5 font-bold uppercase text-white"
              >
                Responder
              </button>
            </div>
          </section>
        )}

        {step === 'desafios' && (
          <section>
            <h2 className="text-xl font-bold text-neutral-900">
              Quais tem sido seus principais desafios? <span className="text-red-600">*</span>
            </h2>
            <p className="mt-1 text-sm text-neutral-500">Você pode marcar mais de uma opção.</p>
            <div className="mt-4 space-y-2">
              {DESAFIOS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggle(desafios, opt, setDesafios)}
                  aria-pressed={desafios.includes(opt)}
                  className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${desafios.includes(opt) ? 'border-[#57A4A0] bg-[#57A4A0]/10 text-neutral-900' : 'border-neutral-300 bg-white text-neutral-700 hover:border-[#57A4A0]'}`}
                >
                  <span className="mr-2 inline-block h-4 w-4 rounded border border-current align-middle" style={{ background: desafios.includes(opt) ? '#57A4A0' : 'transparent' }} />
                  {opt}
                </button>
              ))}
            </div>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex gap-3">
              <button onClick={() => goTo('objetivos')} className="rounded-full border border-neutral-300 px-5 py-3.5 font-semibold text-neutral-600">
                Voltar
              </button>
              <button
                onClick={async () => {
                  if (desafios.length < 1) return setError('Escolha pelo menos uma opção.');
                  await saveLead({ last_step: 'desafios' });
                  goTo('investir');
                }}
                className="flex-1 rounded-full bg-[#50BF41] py-3.5 font-bold uppercase text-white"
              >
                Responder
              </button>
            </div>
          </section>
        )}

        {step === 'investir' && (
          <section>
            <h2 className="text-xl font-bold text-neutral-900">
              Você está disposta a investir em um acompanhamento individualizado para te ajudar a alcançar seu objetivo? <span className="text-red-600">*</span>
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {(['Sim', 'Não'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setInvestir(opt)}
                  aria-pressed={investir === opt}
                  className={`rounded-xl border px-4 py-4 text-base font-bold transition ${investir === opt ? 'border-[#B4155A] bg-[#B4155A]/10 text-[#B4155A]' : 'border-neutral-300 bg-white text-neutral-700 hover:border-[#B4155A]'}`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex gap-3">
              <button onClick={() => goTo('desafios')} className="rounded-full border border-neutral-300 px-5 py-3.5 font-semibold text-neutral-600">
                Voltar
              </button>
              <button onClick={handleSubmit} disabled={submitting} className="flex-1 rounded-full bg-[#50BF41] py-3.5 font-bold uppercase text-white disabled:opacity-60">
                {submitting ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
          </section>
        )}

        {step === 'final' && investir === 'Sim' && (
          <section className="text-left">
            <img src="/nutri-final.gif" alt="Maria Ribeiro fazendo coração e jóia" className="mx-auto w-full max-w-sm rounded-2xl object-cover ring-4 ring-[#57A4A0]/30" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-[#57A4A0]">Formulário enviado</p>
            <h2 className="mt-3 text-2xl font-bold text-neutral-900">Fico muito feliz com a sua decisão de priorizar a sua saúde!</h2>
            <p className="mt-4 text-neutral-700">Estou pronta para te ajudar a conquistar seus objetivos. Clique abaixo e fale direto comigo pelo WhatsApp para darmos o primeiro passo:</p>
            <a href={buildWhatsAppUrl(leadCode(sessionRef.current))} target="_blank" rel="noopener noreferrer" onClick={handleWhatsAppClick} className="mt-8 block w-full rounded-full bg-[#50BF41] py-4 text-center text-base font-bold uppercase text-white">
              Falar com a Nutri
            </a>
          </section>
        )}

        {step === 'final' && investir === 'Não' && (
          <section className="text-left">
            <img src="/nutri-final.gif" alt="Maria Ribeiro fazendo coração e jóia" className="mx-auto w-full max-w-sm rounded-2xl object-cover ring-4 ring-[#57A4A0]/30" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-[#57A4A0]">Formulário enviado</p>
            <h2 className="mt-3 text-2xl font-bold text-neutral-900">Entendo perfeitamente! Fico muito grata por compartilhar seus desafios comigo.</h2>
            <p className="mt-4 text-neutral-700">
              Quero te ajudar mesmo que você ainda não esteja pronta para entrar para o Time Maria Ribeiro. Em breve teremos novidades por aqui para você começar a cuidar da sua saúde hoje mesmo, sem compromisso.
            </p>
            {VIP_GROUP_URL ? (
              <a href={VIP_GROUP_URL} target="_blank" rel="noopener noreferrer" className="mt-8 block w-full rounded-full bg-[#50BF41] py-4 text-base font-bold uppercase text-white">
                Entrar no Grupo VIP
              </a>
            ) : (
              <p className="mt-8 rounded-xl bg-[#57A4A0]/10 px-4 py-3 text-sm font-medium text-[#57A4A0]">Grupo VIP em breve</p>
            )}
          </section>
        )}
      </div>

      <p className="mt-10 text-left text-xs text-neutral-400">Maria Ribeiro Nutricionista — Tijuca, Rio de Janeiro</p>
    </main>
  );
}
