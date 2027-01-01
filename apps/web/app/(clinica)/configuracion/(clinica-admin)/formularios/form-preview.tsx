'use client';

import { useState } from 'react';
import type { FormDefinition } from '@medicalos/validations';
import { Section } from '@/components/section';
import { SpecialtyFields } from '@/components/specialty-fields';
import { toFormInputs } from '@/lib/specialty-form';

/** Los campos como se ven en la consulta. Se pueden probar; nada se guarda. */
export function FormPreview({ title, definition }: { title: string; definition: FormDefinition }) {
  const [values, setValues] = useState(() => toFormInputs({ version: 0, definition, data: {} }));
  return (
    <Section title="Así se ve en la consulta">
      <p className="mb-4 text-muted-foreground">Puedes probar los campos: lo que escribas aquí no se guarda.</p>
      <SpecialtyFields title={title} definition={definition} values={values} disabled={false} error={() => undefined}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))} />
    </Section>
  );
}
