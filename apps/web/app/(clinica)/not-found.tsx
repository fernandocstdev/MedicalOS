import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Lo que no tiene su propio aviso: un documento, un presupuesto, un recibo o una consulta que no existe. */
export default function ClinicNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-16 text-center text-sm">
      <p className="text-muted-foreground">Esto no existe o ya no está disponible.</p>
      <Button asChild variant="outline"><Link href="/">Ir al inicio</Link></Button>
    </div>
  );
}
