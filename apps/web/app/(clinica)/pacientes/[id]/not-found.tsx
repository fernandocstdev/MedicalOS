import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function PatientNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-16 text-center text-sm">
      <p className="text-muted-foreground">Este paciente no existe o fue dado de baja.</p>
      <Button asChild variant="outline"><Link href="/pacientes">Volver a pacientes</Link></Button>
    </div>
  );
}
