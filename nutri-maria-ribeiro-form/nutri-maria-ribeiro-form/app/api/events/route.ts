import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { session_id?: string; event_name?: string; step?: string | null } | null;
  if (!body?.session_id || !body?.event_name) {
    return NextResponse.json({ ok: false, error: 'session_id e event_name obrigatórios' }, { status: 400 });
  }
  const supabase = getSupabase();
  if (!supabase) return NextResponse.json({ ok: true, stored: 'local-only' });
  const { error } = await supabase.from('form_events').insert({
    session_id: body.session_id,
    event_name: body.event_name,
    step: body.step ?? null,
  });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
