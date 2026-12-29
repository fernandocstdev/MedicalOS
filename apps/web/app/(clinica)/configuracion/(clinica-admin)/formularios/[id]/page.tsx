import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { doctorName } from '@/lib/agenda';
import { fieldsText, FORM_STATUS_LABELS } from '@/lib/clinic-forms';
import { FormPreview } from '../form-preview';
import { loadForm } from '../load-form';
import { FormActions } from './form-actions';

export default async function FormPage(props: PageProps<'/configuracion/formularios/[id]'>) {
  const form = await loadForm((await props.params).id);
  const { id, name, status, definition, providers, version } = form;
  const usedBy = providers.length > 0 ? `Lo ${providers.length === 1 ? 'usa' : 'usan'} ${providers.map(doctorName).join(', ')}` : 'Ningún médico tiene esta especialidad';

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/configuracion/formularios"><ArrowLeftIcon /> Formularios</Link>
      </Button>
      <PageHeader
        title={name}
        description={`${FORM_STATUS_LABELS[status]}${definition && status !== 'OFF' ? ` · ${fieldsText(form.fieldCount)} · ${usedBy}` : ''}`}
        actions={(
          <>
            <FormActions form={form} />
            <Button asChild><Link href={`/configuracion/formularios/${id}/editar`}>{definition ? 'Editar campos' : 'Crear formulario'}</Link></Button>
          </>
        )}
      />
      {definition && status !== 'OFF' ? <FormPreview key={version} title={name} definition={definition} /> : (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {status === 'OFF'
              ? 'Tu clínica dejó de usar este formulario. Las consultas nuevas llevan solo la nota general.'
              : 'Esta especialidad no tiene campos propios: en la consulta aparece solo la nota general.'}
          </CardContent>
        </Card>
      )}
    </>
  );
}
