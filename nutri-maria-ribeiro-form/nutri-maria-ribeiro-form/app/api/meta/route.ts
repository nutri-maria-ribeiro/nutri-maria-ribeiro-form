import { NextResponse } from 'next/server';
import { getCapiStatus } from '@/lib/meta-capi';

// Precisa ler o env em runtime (na Vercel), não na hora do build.
export const dynamic = 'force-dynamic';



// GET /api/meta — status da Conversions API, sem expor o token.
// Use para confirmar na Vercel se META_CAPI_ACCESS_TOKEN está configurado.
export async function GET() {
  return NextResponse.json({ ok: true, capi: getCapiStatus() });
}
