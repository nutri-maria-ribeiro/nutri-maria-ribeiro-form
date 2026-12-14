import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

// Recuperação de leads parciais: registra o contato feito no WhatsApp
// para a fila de pendentes não chamar a mesma pessoa duas vezes.
// Exige a senha do dashboard e usa a service_role key no servidor.

const STATUSES = ['pendente', 'chamado', 'respondeu', 'sem_resposta'] as const;

export async function POST(req: NextRequest) {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) {
    return NextResponse.json({ ok: false, error: 'DASHBOARD_PASSWORD não configurada na Vercel' }, { status: 500 });
  }
  if (req.headers.get('x-dashboard-password') !== expected) {
    return NextResponse.json({ ok: false, error: 'Senha incorreta' }, { status: 401 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase não configurado (SUPABASE_SERVICE_ROLE_KEY ausente)' }, { status: 500 });
  }
  const body = (await req.json().catch(() => null)) as { session_id?: string; recovery_status?: string } | null;
  if (!body?.session_id || !STATUSES.includes(body.recovery_status as (typeof STATUSES)[number])) {
    return NextResponse.json({ ok: false, error: 'session_id e recovery_status válidos são obrigatórios' }, { status: 400 });
  }
  const recoveryAt = body.recovery_status === 'pendente' ? null : new Date().toISOString();
  const { data, error } = await supabase
    .from('leads')
    .update({ recovery_status: body.recovery_status, recovery_at: recoveryAt })
    .eq('session_id', body.session_id)
    .select('session_id, recovery_status, recovery_at');
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json({ ok: false, error: 'Lead não encontrado' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, lead: data[0] });
}
