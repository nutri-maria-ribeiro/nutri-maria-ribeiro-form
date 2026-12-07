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

  // Conversions API (server-side): só para eventos com telefone conhecido
  // (LeadParcial, Lead, LeadQualificado, WhatsAppClick). Sem token, é no-op.
  // O event_id é o mesmo do Pixel no navegador, para a Meta deduplicar.
  // A CAPI nunca bloqueia o formulário: falha aqui não retorna erro.
  // Dispara a CAPI EM PARALELO com o Supabase (não em sequência), para
  // não somar os dois tempos de espera — e uma falha no Supabase não
  // impede o envio para a Meta.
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
  const capiPromise =
    capiInputs.length > 0
      ? sendCapiEvents(capiInputs).catch(() => ({ ok: false, configured: true as const, eventsReceived: undefined as number | undefined }))
      : Promise.resolve(null);

  const supabase = getSupabase();
  let supabaseError: string | null = null;
  if (supabase) {
    const { error } = await supabase.from('form_events').insert({
      session_id: body.session_id,
      event_name: body.event_name,
      step: body.step ?? null,
    });
    if (error) supabaseError = error.message;
  }

  const capiResult = await capiPromise;
  const capi = { sent: capiResult?.ok ?? false, eventsReceived: capiResult?.eventsReceived };

  // Se o Supabase falhou e não havia CAPI para compensar, aí sim é erro.
  // Se a CAPI foi enviada, o evento chegou à Meta mesmo sem o registro
  // no dashboard — não vale quebrar o formulário por isso.
  if (supabaseError && !capi.sent) {
    return NextResponse.json({ ok: false, error: supabaseError }, { status: 500 });
  }

  return NextResponse.json({ ok: true, stored: supabase ? 'supabase' : 'local-only', capi });
}
