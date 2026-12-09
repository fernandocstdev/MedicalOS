import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { createBranch } from '../actions';
import { BranchForm } from '../branch-form';

export default function NewBranchPage() {
  return (
    <div className="max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/configuracion/sucursales"><ArrowLeftIcon /> Sucursales</Link>
      </Button>
      <PageHeader title="Nueva sucursal" description="Después podrás agregarle consultorios." />
      <BranchForm action={createBranch} initial={{ name: '', address: '', phone: '' }} submitLabel="Crear sucursal" cancelHref="/configuracion/sucursales" />
    </div>
  );
}
