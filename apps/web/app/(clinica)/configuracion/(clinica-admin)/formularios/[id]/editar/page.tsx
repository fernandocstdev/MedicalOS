import { SettingsHeader } from '../../../../settings-parts';
import { loadForm } from '../../load-form';
import { FormEditor } from './form-editor';

export default async function EditFormPage(props: PageProps<'/configuracion/formularios/[id]/editar'>) {
  const form = await loadForm((await props.params).id);
  return (
    <>
      <SettingsHeader
        back={{ href: `/configuracion/formularios/${form.id}`, label: form.name }}
        title={`${form.definition ? 'Editar' : 'Crear'} formulario`}
        description={`Los cambios aplican a las consultas nuevas; las que ya se abrieron conservan sus campos.${form.status === 'BASE' ? ' Al cambiarlo, dejará de recibir las mejoras del de fábrica.' : ''}`}
      />
      <FormEditor form={form} />
    </>
  );
}
