import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from '@medicalos/validations';

/** Valida y normaliza con un esquema Zod compartido; responde 400 con los errores por campo. */
export class ZodValidationPipe<T extends z.ZodTypeAny> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors:  result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      });
    }
    return result.data;
  }
}
