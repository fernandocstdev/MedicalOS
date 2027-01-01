import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function ArcoRequestNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-16 text-center">
      <p className="text-muted-foreground">Esta solicitud no existe.</p>
      <Button asChild variant="outline"><Link href="/solicitudes-arco">Volver a Solicitudes ARCO</Link></Button>
    </div>
  );
}
