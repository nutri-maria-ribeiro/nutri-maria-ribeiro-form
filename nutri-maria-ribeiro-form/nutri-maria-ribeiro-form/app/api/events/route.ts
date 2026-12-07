import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { capiEventsFor, sendCapiEvents } from '@/lib/meta-capi';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    session_id?: string;
    event_name?: string;
    step?: string | null;
    event_id?: string | null;
    phone?: string | null;
    nome?: string | null;
    lead_status?: string | null;
    fbclid?: string | null;
    fbp?: string | null;
    fbc?: string | null;
  } | null;
  if (!body?.session_id || !body?.event_name) {
    return NextResponse.json({ ok: false, error: 'session_id e event_name obrigatórios' }, { status: 400 });
  }
  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.from('form_events').insert({
      session_id: body.session_id,
      event_name: body.event_name,
      step: body.step ?? null,
    });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  // Conversions API (server-side): só para eventos com telefone conhecido
  // (LeadParcial, Lead, LeadQualificado, WhatsAppClick). Sem token, é no-op.
  // O event_id é o mesmo do Pixel no navegador, para a Meta deduplicar.
  // A CAPI nunca bloqueia o formulário: falha aqui não retorna erro.
  let capi: { sent: boolean; eventsReceived?: number } = { sent: false };
  const eventId = body.event_id || `${body.session_id}-${body.event_name}-${Date.now()}`;
  const capiInputs = capiEventsFor(body.event_name, {
    eventId,
    phone: body.phone ?? null,
    nome: body.nome ?? null,
    fbclid: body.fbclid ?? null,
    fbp: body.fbp ?? null,
    fbc: body.fbc ?? null,
    clientIp: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
    clientUserAgent: req.headers.get('user-agent'),
    sourceUrl: req.headers.get('referer') || null,
    customData: body.lead_status ? { lead_status: body.lead_status } : undefined,
  });
  if (capiInputs.length > 0) {
    const result = await sendCapiEvents(capiInputs);
    capi = { sent: result.ok, eventsReceived: result.eventsReceived };
  }

  return NextResponse.json({ ok: true, stored: supabase ? 'supabase' : 'local-only', capi });
}
