import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getSupabase, type LeadRow } from '@/lib/supabase';
import { saleCapiInput, sendCapiEvent } from '@/lib/meta-capi';

// Fase 1 — Marcar venda fechada no WhatsApp e devolver para o Meta.
//
// POST /api/leads/sale  { session_id, plan, value }
//   plan: 'trimestral' | 'semestral' | 'anual' | 'avulso'
//   value: valor em BRL (ex.: 960). Obrigatório e > 0.
// POST /api/leads/sale  { session_id, resend: true }
//   Reenvia o Purchase de uma venda já marcada cujo envio à Meta falhou
//   (sale_capi_sent = false), com o MESMO event_id — sem duplicar.
//
// Exige a senha do dashboard no header x-dashboard-password.
// A venda é a verdade do negócio: ela é gravada no Supabase mesmo que
// a Meta esteja fora do ar. Nesse caso a resposta traz capi.sent=false
// e o dashboard mostra "Meta: não enviado" com botão de reenvio.
// Nada aqui lê o WhatsApp: a venda é marcada por uma pessoa.

const PLANS = ['trimestral', 'semestral', 'anual', 'avulso'] as const;
type Plan = (typeof PLANS)[number];

function checkPassword(req: NextRequest): NextResponse | null {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) {
    return NextResponse.json({ ok: false, error: 'DASHBOARD_PASSWORD não configurada na Vercel' }, { status: 500 });
  }
  if (req.headers.get('x-dashboard-password') !== expected) {
    return NextResponse.json({ ok: false, error: 'Senha incorreta' }, { status: 401 });
  }
  return null;
}

export async function POST(req: NextRequest) {
  const authError = checkPassword(req);
  if (authError) return authError;

  const body = (await req.json().catch(() => null)) as {
    session_id?: string;
    plan?: string;
    value?: unknown;
    resend?: boolean;
  } | null;
  if (!body?.session_id) {
    return NextResponse.json({ ok: false, error: 'session_id obrigatório' }, { status: 400 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase não configurado' }, { status: 500 });
  }

  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('*')
    .eq('session_id', body.session_id)
    .maybeSingle();
  if (leadError) return NextResponse.json({ ok: false, error: leadError.message }, { status: 500 });
  if (!lead) return NextResponse.json({ ok: false, error: 'Lead não encontrado' }, { status: 404 });
  const row = lead as LeadRow;

  // --- Reenvio de uma venda já marcada ---
  if (body.resend === true) {
    if (row.sale_status !== 'vendido' || !row.sale_event_id || !row.sale_value) {
      return NextResponse.json({ ok: false, error: 'Este lead não tem venda marcada para reenviar.' }, { status: 400 });
    }
    if (row.sale_capi_sent) {
      return NextResponse.json({ ok: true, already_sent: true, capi: { sent: true } });
    }
    const capi = await sendSaleToMeta(row);
    if (capi.ok) {
      await supabase.from('leads').update({ sale_capi_sent: true }).eq('session_id', row.session_id);
    }
    return NextResponse.json({ ok: true, capi: { sent: capi.ok, error: capi.error } });
  }

  // --- Marcar venda nova ---
  if (row.sale_status === 'vendido') {
    return NextResponse.json({ ok: false, error: 'Este lead já tem venda marcada.' }, { status: 409 });
  }
  const plan = body.plan as Plan;
  if (!PLANS.includes(plan)) {
    return NextResponse.json({ ok: false, error: 'Plano inválido. Use trimestral, semestral, anual ou avulso.' }, { status: 400 });
  }
  const value = typeof body.value === 'number' ? body.value : Number(body.value);
  if (!Number.isFinite(value) || value <= 0 || value > 100000) {
    return NextResponse.json({ ok: false, error: 'Informe um valor válido em reais.' }, { status: 400 });
  }

  const saleEventId = randomUUID();
  const soldAt = new Date().toISOString();
  const { error: updateError } = await supabase
    .from('leads')
    .update({
      sale_status: 'vendido',
      sale_plan: plan,
      sale_value: value,
      sold_at: soldAt,
      sale_event_id: saleEventId,
      sale_capi_sent: false,
    })
    .eq('session_id', row.session_id);
  if (updateError) return NextResponse.json({ ok: false, error: updateError.message }, { status: 500 });

  // Auditoria: a venda também vira um evento no funil.
  await supabase.from('form_events').insert({
    session_id: row.session_id,
    event_name: 'Purchase',
    step: 'venda',
  });

  const capi = await sendSaleToMeta({ ...row, sale_event_id: saleEventId, sale_value: value, sale_plan: plan, sold_at: soldAt });
  if (capi.ok) {
    await supabase.from('leads').update({ sale_capi_sent: true }).eq('session_id', row.session_id);
  }

  return NextResponse.json({
    ok: true,
    sale: { plan, value, sold_at: soldAt },
    capi: { sent: capi.ok, error: capi.error, configured: capi.configured },
  });
}

async function sendSaleToMeta(lead: LeadRow): Promise<{ ok: boolean; configured: boolean; error?: string }> {
  const result = await sendCapiEvent(
    saleCapiInput({
      eventId: lead.sale_event_id || randomUUID(),
      eventTime: lead.sold_at ? Math.floor(new Date(lead.sold_at).getTime() / 1000) : Math.floor(Date.now() / 1000),
      phone: lead.whatsapp,
      nome: lead.nome,
      fbclid: lead.fbclid,
      fbp: lead.fbp,
      fbc: lead.fbc,
      value: Number(lead.sale_value),
      salePlan: lead.sale_plan || 'avulso',
      leadStatus: lead.lead_status,
    }),
  );
  return { ok: result.ok, configured: result.configured, error: result.error };
}
