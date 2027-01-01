import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { doctorName } from '@/lib/agenda';
import { fieldsText, FORM_STATUS_LABELS } from '@/lib/clinic-forms';
import { SettingsHeader } from '../../../settings-parts';
import { FormPreview } from '../form-preview';
import { loadForm } from '../load-form';
import { FormActions } from './form-actions';

export default async function FormPage(props: PageProps<'/configuracion/formularios/[id]'>) {
  const form = await loadForm((await props.params).id);
  const { id, name, status, definition, providers, version } = form;
  const usedBy = providers.length > 0 ? `Lo ${providers.length === 1 ? 'usa' : 'usan'} ${providers.map(doctorName).join(', ')}` : 'Ningún médico tiene esta especialidad';
  const inUse  = definition && status !== 'OFF';

  return (
    <>
      <SettingsHeader
        back={{ href: '/configuracion/formularios', label: 'Formularios' }}
        title={name}
        description={`${FORM_STATUS_LABELS[status]}${inUse ? ` · ${fieldsText(form.fieldCount)} · ${usedBy}` : ''}`}
        actions={(
          <>
            <FormActions form={form} />
            <Button asChild><Link href={`/configuracion/formularios/${id}/editar`}>{definition ? 'Editar campos' : 'Crear formulario'}</Link></Button>
          </>
        )}
      />
      {inUse ? <FormPreview key={version} title={name} definition={definition} /> : (
        <p className="text-muted-foreground">
          {status === 'OFF'
            ? 'Tu clínica dejó de usar este formulario. Las consultas nuevas llevan solo la nota general.'
            : 'Esta especialidad no tiene campos propios: en la consulta aparece solo la nota general.'}
        </p>
      )}
    </>
  );
}
