'use client';

import { useMemo, useState } from 'react';
import type { LeadRow } from '@/lib/supabase';

type EventRow = { session_id: string; event_name: string; step: string | null; created_at: string };

type Filter = 'todos' | 'parciais' | 'sim' | 'nao';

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (filter === 'parciais' && l.status !== 'parcial') return false;
      if (filter === 'sim' && l.lead_status !== 'preparado') return false;
      if (filter === 'nao' && l.lead_status !== 'nao_preparado') return false;
      if (q && !(l.nome || '').toLowerCase().includes(q) && !(l.whatsapp || '').includes(q)) return false;
      return true;
    });
  }, [leads, filter, search]);

  const kpis = useMemo(() => {
    const completos = leads.filter((l) => l.status === 'completo');
    return {
      visitas: new Set(events.filter((e) => e.event_name === 'ViewContent').map((e) => e.session_id)).size || leads.length,
      iniciados: leads.length,
      completos: completos.length,
      sim: leads.filter((l) => l.lead_status === 'preparado').length,
      nao: leads.filter((l) => l.lead_status === 'nao_preparado').length,
      parciais: leads.filter((l) => l.status === 'parcial').length,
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

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Visitas', kpis.visitas],
          ['Iniciados', kpis.iniciados],
          ['Completos', kpis.completos],
          ['Sim (prontos)', kpis.sim],
          ['Não', kpis.nao],
          ['Parciais p/ recuperar', kpis.parciais],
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
                    {l.whatsapp ? (
                      <a href={waLink(l.whatsapp)} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap rounded-full bg-[#50BF41] px-3 py-1.5 text-xs font-bold text-white">
                        Chamar no WhatsApp
                      </a>
                    ) : (
                      '—'
                    )}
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
    </main>
  );
}
