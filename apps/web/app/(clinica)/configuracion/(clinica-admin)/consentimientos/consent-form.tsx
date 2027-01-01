'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { ConsentFields, type ConsentValues } from '@/components/consent-fields';
import { FormFrame } from '@/components/form-frame';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { deleteConsent, saveConsent, type ConsentResult } from './actions';

/** Alta y edición de un texto. `id` nulo: es nuevo. */
export function ConsentForm({ id, initial }: { id: string | null; initial: ConsentValues }) {
  const [values, setValues] = useState(initial);
  const [result, setResult] = useState<ConsentResult>({});
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ConsentResult>) => startTransition(async () => setResult((await action()) ?? {}));

  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); run(() => saveConsent(id, values)); }}>
      <FormFrame errors={pending ? undefined : result.fieldErrors} actions={(
        <>
          {id && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button type="button" variant="ghost" className="mr-auto" disabled={pending}>Eliminar</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar “{initial.title}”?</AlertDialogTitle>
                  <AlertDialogDescription>Ya no se podrá elegir en las consultas. Los emitidos se conservan. No se puede deshacer.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => run(() => deleteConsent(id))}>Eliminar</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button asChild variant="outline"><Link href="/configuracion/consentimientos">Cancelar</Link></Button>
          <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar'}</Button>
        </>
      )}>
        <ConsentFields values={values} onChange={setValues} errors={result.fieldErrors} disabled={pending} />
        <p className="text-muted-foreground">
          Al imprimirlo se agregan la clínica, el lugar y la fecha, los datos del paciente y los espacios de firma, con los dos testigos que pide la NOM-004.
          Revisa el texto con tu asesor legal.
        </p>
        {result.error && <Alert variant="destructive"><AlertDescription>{result.error}</AlertDescription></Alert>}
      </FormFrame>
    </form>
  );
}
