'use client';

import { useState } from 'react';
import type { FormDefinition } from '@medicalos/validations';
import { SpecialtyFields } from '@/components/specialty-fields';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toFormInputs } from '@/lib/specialty-form';

/** Los campos como se ven en la consulta. Se pueden probar; nada se guarda. */
export function FormPreview({ title, definition }: { title: string; definition: FormDefinition }) {
  const [values, setValues] = useState(() => toFormInputs({ version: 0, definition, data: {} }));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Así se ve en la consulta</CardTitle>
        <CardDescription>Puedes probar los campos: lo que escribas aquí no se guarda.</CardDescription>
      </CardHeader>
      <CardContent>
        <SpecialtyFields title={title} definition={definition} values={values} disabled={false} error={() => undefined}
          onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))} />
      </CardContent>
    </Card>
  );
}
