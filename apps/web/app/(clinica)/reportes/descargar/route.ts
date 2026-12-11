import { PAYMENT_METHOD_LABELS } from '@medicalos/types';
import { reportQuerySchema } from '@medicalos/validations';
import { localDateOf, formatTime } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import type { PaymentRow } from '@/lib/reports';
import { getMe } from '@/lib/session';

/** Celda de CSV. Un texto que empieza como fórmula lleva apóstrofo para que Excel no la ejecute. */
function text(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Pagos del periodo en CSV, que Excel abre directamente. Los permisos los revisa la API. */
export async function GET(request: Request) {
  const query = reportQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return new Response('Periodo inválido', { status: 400 });
  try {
    const { from, to } = query.data;
    const [rows, { tenant }] = await Promise.all([apiFetch<PaymentRow[]>(`/reports/payments?${new URLSearchParams({ from, to })}`), getMe()]);
    const lines = [
      ['Recibo', 'Fecha', 'Hora', 'Tipo', 'Cobro', 'Paciente', 'Forma de pago', 'Importe', 'Registró'].map(text),
      ...rows.map((row) => [
        row.folio, localDateOf(row.createdAt, tenant.timezone), formatTime(row.createdAt, tenant.timezone), text(row.kind === 'REFUND' ? 'Reembolso' : 'Pago'),
        row.chargeFolio, text(row.patient), text(PAYMENT_METHOD_LABELS[row.method]), row.amount, text(row.by),
      ]),
    ];
    // BOM: sin él, Excel lee mal los acentos
    return new Response(`﻿${lines.map((line) => line.join(',')).join('\r\n')}\r\n`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="pagos-${from}-a-${to}.csv"`,
      },
    });
  } catch (error) {
    if (error instanceof ApiError) return new Response('No se pudo descargar', { status: error.status });
    throw error;
  }
}
