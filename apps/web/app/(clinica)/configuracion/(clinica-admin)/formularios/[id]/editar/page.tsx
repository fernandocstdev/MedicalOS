import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { loadForm } from '../../load-form';
import { FormEditor } from './form-editor';

export default async function EditFormPage(props: PageProps<'/configuracion/formularios/[id]/editar'>) {
  const form = await loadForm((await props.params).id);
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href={`/configuracion/formularios/${form.id}`}><ArrowLeftIcon /> {form.name}</Link>
      </Button>
      <PageHeader
        title={`${form.definition ? 'Editar' : 'Crear'} formulario`}
        description={`${form.name}. Los cambios aplican a las consultas nuevas; las que ya se abrieron conservan sus campos.${form.status === 'BASE' ? ' Al cambiarlo, dejará de recibir las mejoras del de fábrica.' : ''}`}
      />
      <FormEditor form={form} />
    </>
  );
}
