import { NextResponse, type NextRequest } from 'next/server';
import { ApiError, apiFetch, RATE_LIMITED_MESSAGE } from '@/lib/api-client';

/** Abre un adjunto: la API revisa el permiso, lo registra en la bitácora y da un enlace que dura unos minutos. */
export async function GET(request: NextRequest, { params }: RouteContext<'/pacientes/[id]/archivos/[fileId]'>) {
  const { fileId } = await params;
  const download = request.nextUrl.searchParams.get('descargar') === '1';
  try {
    const { url } = await apiFetch<{ url: string }>(`/patient-files/${encodeURIComponent(fileId)}/link?download=${download ? 1 : 0}`);
    return NextResponse.redirect(url, { status: 307, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const message = error.status === 429 ? RATE_LIMITED_MESSAGE
      : error.status === 503 ? 'El almacenamiento de archivos no está configurado.'
      : 'Este archivo no existe o no tienes permiso para verlo.';
    return new NextResponse(message, { status: error.status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
}
