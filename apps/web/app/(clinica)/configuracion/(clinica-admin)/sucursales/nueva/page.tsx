import { SettingsHeader } from '../../../settings-parts';
import { createBranch } from '../actions';
import { BranchForm } from '../branch-form';

export default function NewBranchPage() {
  return (
    <>
      <SettingsHeader back={{ href: '/configuracion/sucursales', label: 'Sucursales' }} title="Agregar sucursal" description="Después podrás agregarle consultorios." />
      <BranchForm action={createBranch} initial={{ name: '', address: '', phone: '' }} submitLabel="Agregar sucursal" cancelHref="/configuracion/sucursales" />
    </>
  );
}
