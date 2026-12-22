import { z } from 'zod';

/** Plan y periodo que elige el administrador; el precio lo pone el servidor. */
export const choosePlanSchema = z.object({
  plan:     z.enum(['STARTER', 'CLINICA', 'PRO'], { error: 'Elige un plan' }),
  interval: z.enum(['month', 'year'], { error: 'Elige si pagas por mes o por año' }),
}).strict();

export type ChoosePlanInput = z.infer<typeof choosePlanSchema>;
