import { z } from 'zod';
import { calendarDateSchema } from './calendar-date';

const MAX_DAYS = 366;

/** Periodo de un reporte, con ambos días incluidos. */
export const reportQuerySchema = z.object({ from: calendarDateSchema, to: calendarDateSchema }).strict()
  .refine(({ from, to }) => from <= to, { message: 'El fin no puede ser anterior al inicio', path: ['to'] })
  .refine(({ from, to }) => (Date.parse(to) - Date.parse(from)) / 86_400_000 < MAX_DAYS, { message: 'Elige un periodo de hasta un año', path: ['to'] });

export type ReportQuery = z.infer<typeof reportQuerySchema>;
