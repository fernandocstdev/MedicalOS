import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function ProviderNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <p className="text-muted-foreground">Este médico no existe.</p>
      <Button asChild variant="outline"><Link href="/agenda/medicos">Volver a Médicos</Link></Button>
    </div>
  );
}
