'use client';

import { useMemo, useState } from 'react';
import type { LeadRow } from '@/lib/supabase';

type EventRow = { session_id: string; event_name: string; step: string | null; created_at: string };

type Filter = 'todos' | 'parciais' | 'sim' | 'nao';

type StageFilter = 'todas' | 'intro' | 'nome' | 'whatsapp' | 'objetivos' | 'desafios' | 'investir' | 'completo' | 'whatsapp_click';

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

function toCsv(leads: LeadRow[]): string {
  const header = ['nome', 'whatsapp', 'status', 'lead_status', 'ultima_etapa', 'objetivos', 'desafios', 'disposta_investir', 'utm_source', 'utm_medium', 'utm_campaign', 'created_at'];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = leads.map((l) =>
    [l.nome, l.whatsapp, l.status, l.lead_status, l.last_step, (l.objetivos || []).join('; '), (l.desafios || []).join('; '), l.disposta_investir, l.utm_source, l.utm_medium, l.utm_campaign, l.created_at].map(esc).join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export default function Dashboard() {
  const [password, setPassword] = useState('');
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [filter, setFilter] = useState<Filter>('todos');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('todas');
  const [deleteTarget, setDeleteTarget] = useState<LeadRow | null>(null);
  const [deleteText, setDeleteText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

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
      if (stageFilter === 'completo' && l.status !== 'completo') return false;
      if (stageFilter === 'whatsapp_click' && !l.whatsapp_clicked) return false;
      if (['intro', 'nome', 'whatsapp', 'objetivos', 'desafios', 'investir'].includes(stageFilter) && l.last_step !== stageFilter) return false;
      if (q && !(l.nome || '').toLowerCase().includes(q) && !(l.whatsapp || '').includes(q)) return false;
      return true;
    });
  }, [leads, filter, search, stageFilter]);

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
    };
  }, [leads, events]);

  const funnel = useMemo(() => {
    const distinct = (name: string, step?: string) =>
      new Set(events.filter((e) => e.event_name === name && (!step || e.step === step)).map((e) => e.session_id)).size;
    const view = distinct('ViewContent') || leads.length;
    const steps = [
      { label: 'Abriu o formulário', value: view },
      { label: 'Chegou ao nome', value: distinct('FormStep', 'nome') || leads.length },
      { label: 'Informou WhatsApp (lead parcial criado)', value: distinct('LeadParcial') || leads.filter((l) => l.whatsapp).length },
      { label: 'Respondeu objetivos', value: distinct('FormStep', 'objetivos') || 0 },
      { label: 'Respondeu desafios', value: distinct('FormStep', 'desafios') || 0 },
      { label: 'Completou (Sim/Não)', value: leads.filter((l) => l.status === 'completo').length },
      { label: 'Clicou em Falar com a Nutri (WhatsApp)', value: distinct('WhatsAppClick') || leads.filter((l) => l.whatsapp_clicked).length },
    ];
    return steps.map((s, i) => ({ ...s, pct: view ? Math.round((s.value / view) * 100) : 0, drop: i === 0 ? 0 : steps[i - 1].value - s.value }));
  }, [events, leads]);

  function exportCsv() {
    const blob = new Blob(['\ufeff' + toCsv(filtered)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leads-maria-ribeiro-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
    <main className="mx-auto w-full max-w-6xl px-5 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Dashboard — Maria Ribeiro</h1>
          <p className="text-sm text-neutral-500">Leads, cliques e abandono por etapa do funil.</p>
        </div>
        <button onClick={exportCsv} className="rounded-full bg-[#57A4A0] px-5 py-2.5 font-semibold text-white">
          Exportar CSV ({filtered.length})
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
        {[
          ['Visitas', kpis.visitas],
          ['Iniciados', kpis.iniciados],
          ['Completos', kpis.completos],
          ['Sim (prontos)', kpis.sim],
          ['Não', kpis.nao],
          ['Parciais p/ recuperar', kpis.parciais],
          ['Clicou no WhatsApp', kpis.whatsappClicks],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-neutral-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
            <p className="mt-1 text-3xl font-bold text-neutral-900">{value}</p>
          </div>
        ))}
      </div>

      <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-bold text-neutral-900">Funil por etapa</h2>
        <div className="mt-4 space-y-3">
          {funnel.map((f) => (
            <div key={f.label}>
              <div className="flex justify-between text-sm">
                <span className="font-medium text-neutral-700">{f.label}</span>
                <span className="font-bold text-neutral-900">
                  {f.value} · {f.pct}%{f.drop > 0 ? ` · -${f.drop} na etapa` : ''}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-100">
                <div className="h-full rounded-full bg-[#57A4A0]" style={{ width: `${f.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          {(['todos', 'parciais', 'sim', 'nao'] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === f ? 'bg-[#B4155A] text-white' : 'bg-neutral-100 text-neutral-700'}`}>
              {f === 'todos' ? 'Todos' : f === 'parciais' ? 'Parciais' : f === 'sim' ? 'Sim (prontos)' : 'Não'}
            </button>
          ))}
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome ou telefone…" className="ml-auto min-w-56 flex-1 rounded-full border border-neutral-300 px-4 py-2 text-sm outline-none focus:border-[#57A4A0] sm:flex-none" />
        </div>

        <div className="mt-5 border-t border-neutral-100 pt-4">
          <h3 className="text-sm font-bold text-neutral-900">Ver por etapa</h3>
          <p className="mt-1 text-xs leading-relaxed text-neutral-500">
            As etapas antes do WhatsApp ainda não geram um lead com nome e telefone, porque o lead só é salvo a partir do WhatsApp. Por isso a lista pode estar vazia em Introdução e Nome, mas o funil acima mostra quantas sessões pararam em cada etapa.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                ['todas', 'Todas'],
                ['intro', 'Parou na Introdução'],
                ['nome', 'Parou no Nome'],
                ['whatsapp', 'Parou no WhatsApp'],
                ['objetivos', 'Parou em Objetivos'],
                ['desafios', 'Parou em Desafios'],
                ['investir', 'Parou em Investir'],
                ['completo', 'Completou'],
                ['whatsapp_click', 'Clicou no WhatsApp'],
              ] as [StageFilter, string][]
            ).map(([id, label]) => (
              <button key={id} onClick={() => setStageFilter(id)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${stageFilter === id ? 'bg-[#57A4A0] text-white' : 'bg-neutral-100 text-neutral-700'}`}>
                {label} ({stageCounts[id]})
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-neutral-500">
                <th className="py-2 pr-3">Nome</th>
                <th className="py-2 pr-3">Telefone</th>
                <th className="py-2 pr-3">Última etapa</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Sim/Não</th>
                <th className="py-2 pr-3">Origem</th>
                <th className="py-2 pr-3">Respostas</th>
                <th className="py-2 pr-3">Data</th>
                <th className="py-2">Ação</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id || l.session_id} className="border-b align-top">
                  <td className="py-3 pr-3 font-semibold text-neutral-900">{l.nome || '—'}</td>
                  <td className="py-3 pr-3">{l.whatsapp || '—'}</td>
                  <td className="py-3 pr-3">{STEP_LABELS[l.last_step || ''] || l.last_step || '—'}</td>
                  <td className="py-3 pr-3">
                    <span className={`rounded-full px-2 py-1 text-xs font-bold ${l.status === 'completo' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>{l.status === 'completo' ? 'Completo' : 'Parcial'}</span>
                  </td>
                  <td className="py-3 pr-3">{l.lead_status === 'preparado' ? 'Sim' : l.lead_status === 'nao_preparado' ? 'Não' : '—'}</td>
                  <td className="py-3 pr-3 text-neutral-600">{[l.utm_source, l.utm_medium, l.utm_campaign].filter(Boolean).join(' / ') || '—'}</td>
                  <td className="py-3 pr-3 text-xs text-neutral-600">
                    {(l.objetivos || []).length ? `Obj: ${(l.objetivos || []).join('; ')}` : ''}
                    {(l.desafios || []).length ? <br /> : null}
                    {(l.desafios || []).length ? `Des: ${(l.desafios || []).join('; ')}` : ''}
                    {!l.objetivos?.length && !l.desafios?.length ? '—' : ''}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-neutral-600">{l.created_at ? new Date(l.created_at).toLocaleString('pt-BR') : '—'}</td>
                  <td className="py-3">
                    <div className="flex items-center gap-2">
                      {l.whatsapp ? (
                        <a href={waLink(l.whatsapp)} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap rounded-full bg-[#50BF41] px-3 py-1.5 text-xs font-bold text-white">
                          Chamar no WhatsApp
                        </a>
                      ) : (
                        '—'
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(l);
                          setDeleteText('');
                          setDeleteError('');
                        }}
                        title="Excluir lead"
                        aria-label={`Excluir lead ${l.nome || l.whatsapp || ''}`}
                        className="rounded-full border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                          <path d="M3 6h18" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-neutral-500">
                    Nenhum lead neste filtro ainda. Os parciais aparecem aqui assim que a pessoa informar nome + WhatsApp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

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
    </main>
  );
}
