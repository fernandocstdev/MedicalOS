import { z } from 'zod';
import { calendarDateSchema } from './calendar-date';

const MAX_DAYS = 366;

/** Cómo se agrupa la serie de un reporte. */
export const REPORT_GROUPS = ['day', 'week', 'month'] as const;
export type ReportGroup = (typeof REPORT_GROUPS)[number];

const period = { from: calendarDateSchema, to: calendarDateSchema };

function withinAYear({ from, to }: { from: string; to: string }, ctx: z.RefinementCtx): void {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message, path: ['to'] });
  if (from > to) issue('El fin no puede ser anterior al inicio');
  else if ((Date.parse(to) - Date.parse(from)) / 86_400_000 >= MAX_DAYS) issue('Elige un periodo de hasta un año');
}

/** Periodo de un reporte, con ambos días incluidos. */
export const reportQuerySchema = z.object(period).strict().superRefine(withinAYear);

/** Periodo de un reporte con serie. Sin `group`: por día hasta 31 días y, después, por mes. */
export const reportSeriesQuerySchema = z.object({ ...period, group: z.enum(REPORT_GROUPS).optional() }).strict().superRefine(withinAYear);

export type ReportQuery = z.infer<typeof reportQuerySchema>;
export type ReportSeriesQuery = z.infer<typeof reportSeriesQuerySchema>;
