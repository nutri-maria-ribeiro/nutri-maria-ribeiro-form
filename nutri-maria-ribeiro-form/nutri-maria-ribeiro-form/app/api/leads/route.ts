import { NextRequest, NextResponse } from 'next/server';
import { getSupabase, getSupabaseAdmin } from '@/lib/supabase';

type LeadPayload = {
  session_id: string;
  nome?: string | null;
  whatsapp?: string | null;
  objetivos?: string[];
  desafios?: string[];
  disposta_investir?: string | null;
  status?: 'parcial' | 'completo';
  lead_status?: 'preparado' | 'nao_preparado' | null;
  last_step?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  fbclid?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  referrer?: string | null;
  whatsapp_clicked?: boolean;
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as LeadPayload | null;
  if (!body?.session_id) {
    return NextResponse.json({ ok: false, error: 'session_id obrigatório' }, { status: 400 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    // Sem Supabase configurado: o formulário continua funcionando e
    // guarda o progresso em localStorage no navegador. Nada é perdido
    // na tela; só não há salvamento no servidor/dashboard.
    return NextResponse.json({ ok: true, stored: 'local-only' });
  }

  // Fase 1: fbp/fbc são os cookies do Pixel. Sem eles, uma venda marcada
  // dias depois não consegue ser atribuída ao clique do anúncio — por
  // isso passam a ser guardados no lead, junto com o fbclid que já era.
  // Se o cookie sumiu (expirou) num save posterior, preserva o valor
  // que já estava gravado em vez de apagar com null.
  const { data: existing } = await supabase
    .from('leads')
    .select('fbp,fbc')
    .eq('session_id', body.session_id)
    .maybeSingle();

  const payload = {
    session_id: body.session_id,
    nome: body.nome ?? null,
    whatsapp: body.whatsapp ?? null,
    objetivos: body.objetivos ?? [],
    desafios: body.desafios ?? [],
    disposta_investir: body.disposta_investir ?? null,
    status: body.status ?? 'parcial',
    lead_status: body.lead_status ?? null,
    last_step: body.last_step ?? null,
    utm_source: body.utm_source ?? null,
    utm_medium: body.utm_medium ?? null,
    utm_campaign: body.utm_campaign ?? null,
    utm_content: body.utm_content ?? null,
    utm_term: body.utm_term ?? null,
    fbclid: body.fbclid ?? null,
    fbp: body.fbp ?? (existing as { fbp?: string | null } | null)?.fbp ?? null,
    fbc: body.fbc ?? (existing as { fbc?: string | null } | null)?.fbc ?? null,
    referrer: body.referrer ?? null,
    whatsapp_clicked: body.whatsapp_clicked ?? false,
  };

  const { error } = await supabase.from('leads').upsert(payload, { onConflict: 'session_id' });
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, stored: 'supabase' });
}

export async function GET(req: NextRequest) {
  // Dashboard: exige a senha. A senha vem no header x-dashboard-password
  // ou na query ?password= — a página /dashboard envia via header.
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) {
    return NextResponse.json({ ok: false, error: 'DASHBOARD_PASSWORD não configurada na Vercel' }, { status: 500 });
  }
  const provided = req.headers.get('x-dashboard-password') || req.nextUrl.searchParams.get('password');
  if (provided !== expected) {
    return NextResponse.json({ ok: false, error: 'Senha incorreta' }, { status: 401 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase não configurado' }, { status: 500 });
  }

  const [leadsRes, eventsRes] = await Promise.all([
    supabase.from('leads').select('*').order('created_at', { ascending: false }).limit(2000),
    supabase.from('form_events').select('session_id,event_name,step,created_at').order('created_at', { ascending: false }).limit(5000),
  ]);
  if (leadsRes.error) return NextResponse.json({ ok: false, error: leadsRes.error.message }, { status: 500 });
  if (eventsRes.error) return NextResponse.json({ ok: false, error: eventsRes.error.message }, { status: 500 });

  return NextResponse.json({ ok: true, leads: leadsRes.data ?? [], events: eventsRes.data ?? [] });
}

export async function DELETE(req: NextRequest) {
  // Excluir um lead: exige a mesma senha do dashboard no header
  // x-dashboard-password. Recebe { session_id } e apaga o lead dessa
  // sessão em leads e os eventos dessa sessão em form_events.
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) {
    return NextResponse.json({ ok: false, error: 'DASHBOARD_PASSWORD não configurada na Vercel' }, { status: 500 });
  }
  const provided = req.headers.get('x-dashboard-password');
  if (provided !== expected) {
    return NextResponse.json({ ok: false, error: 'Senha incorreta' }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { session_id?: string } | null;
  if (!body?.session_id) {
    return NextResponse.json({ ok: false, error: 'session_id obrigatório' }, { status: 400 });
  }

  // DELETE com a service_role key: o RLS não tem política de DELETE para
  // anon, então com a chave anon o delete é bloqueado em silêncio (a rota
  // respondia ok sem apagar nada). Com a service_role o RLS é bypassado.
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Exclusão não configurada no servidor (SUPABASE_SERVICE_ROLE_KEY ausente)' }, { status: 500 });
  }

  const [eventsRes, leadsRes] = await Promise.all([
    supabase.from('form_events').delete().eq('session_id', body.session_id),
    supabase.from('leads').delete().eq('session_id', body.session_id),
  ]);
  if (eventsRes.error) return NextResponse.json({ ok: false, error: eventsRes.error.message }, { status: 500 });
  if (leadsRes.error) return NextResponse.json({ ok: false, error: leadsRes.error.message }, { status: 500 });
  // Conferir que a linha sumiu de verdade: o delete com anon retornava
  // sucesso sem apagar nada; sem essa checagem o dashboard removeria o
  // lead só da tela e ele voltaria ao recarregar.
  const deletedRows = leadsRes.data as unknown;
  if (Array.isArray(deletedRows) && deletedRows.length === 0) {
    return NextResponse.json({ ok: false, error: 'Lead não apagado no banco (nenhuma linha removida)' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
