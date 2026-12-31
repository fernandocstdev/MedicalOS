import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function ChargeNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-16 text-center">
      <p className="text-muted-foreground">Este cobro no existe.</p>
      <Button asChild variant="outline"><Link href="/cobros">Volver a Cobros</Link></Button>
    </div>
  );
}
