import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

// Roteiros de vídeo da Maria — ambiente dentro do dashboard.
// Todas as operações exigem a senha do dashboard e usam a service_role
// key no servidor (a tabela roteiros tem RLS sem política para anon).

const STATUSES = ['ideia', 'pronto', 'gravado', 'postado'] as const;
type RoteiroStatus = (typeof STATUSES)[number];

type RoteiroPayload = {
  id?: string;
  titulo?: string;
  categoria?: string | null;
  status?: string;
  conteudo?: string;
  tags?: string[];
  link?: string | null;
};

function authorize(req: NextRequest): NextResponse | null {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) {
    return NextResponse.json({ ok: false, error: 'DASHBOARD_PASSWORD não configurada na Vercel' }, { status: 500 });
  }
  const provided = req.headers.get('x-dashboard-password');
  if (provided !== expected) {
    return NextResponse.json({ ok: false, error: 'Senha incorreta' }, { status: 401 });
  }
  return null;
}

function cleanPayload(body: RoteiroPayload) {
  const titulo = String(body.titulo || '').trim();
  if (!titulo) return { error: 'Informe o título do roteiro.' };
  const status: RoteiroStatus = STATUSES.includes(body.status as RoteiroStatus)
    ? (body.status as RoteiroStatus)
    : 'ideia';
  const tags = Array.from(
    new Set(
      (Array.isArray(body.tags) ? body.tags : [])
        .map((t) => String(t).trim())
        .filter(Boolean)
        .slice(0, 12),
    ),
  );
  return {
    value: {
      titulo,
      categoria: body.categoria ? String(body.categoria).trim() : null,
      status,
      conteudo: String(body.conteudo || ''),
      tags,
      link: body.link ? String(body.link).trim() : null,
    },
  };
}

export async function GET(req: NextRequest) {
  const denied = authorize(req);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase não configurado (SUPABASE_SERVICE_ROLE_KEY ausente)' }, { status: 500 });
  }
  const { data, error } = await supabase
    .from('roteiros')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(1000);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, roteiros: data ?? [] });
}

export async function POST(req: NextRequest) {
  const denied = authorize(req);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase não configurado (SUPABASE_SERVICE_ROLE_KEY ausente)' }, { status: 500 });
  }
  const body = (await req.json().catch(() => null)) as RoteiroPayload | null;
  if (!body) return NextResponse.json({ ok: false, error: 'Dados do roteiro obrigatórios' }, { status: 400 });
  const cleaned = cleanPayload(body);
  if (!cleaned.value) return NextResponse.json({ ok: false, error: cleaned.error }, { status: 400 });
  const { data, error } = await supabase.from('roteiros').insert(cleaned.value).select('*').single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, roteiro: data });
}

export async function PUT(req: NextRequest) {
  const denied = authorize(req);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase não configurado (SUPABASE_SERVICE_ROLE_KEY ausente)' }, { status: 500 });
  }
  const body = (await req.json().catch(() => null)) as RoteiroPayload | null;
  if (!body?.id) return NextResponse.json({ ok: false, error: 'id do roteiro obrigatório' }, { status: 400 });
  const cleaned = cleanPayload(body);
  if (!cleaned.value) return NextResponse.json({ ok: false, error: cleaned.error }, { status: 400 });
  const { data, error } = await supabase
    .from('roteiros')
    .update({ ...cleaned.value, updated_at: new Date().toISOString() })
    .eq('id', body.id)
    .select('*')
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, roteiro: data });
}

export async function DELETE(req: NextRequest) {
  const denied = authorize(req);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase não configurado (SUPABASE_SERVICE_ROLE_KEY ausente)' }, { status: 500 });
  }
  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  if (!body?.id) return NextResponse.json({ ok: false, error: 'id do roteiro obrigatório' }, { status: 400 });
  const { error } = await supabase.from('roteiros').delete().eq('id', body.id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
