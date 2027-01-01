import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function SettingsNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <p className="text-muted-foreground">Esto no existe o ya se eliminó.</p>
      <Button asChild variant="outline"><Link href="/configuracion">Volver a Configuración</Link></Button>
    </div>
  );
}
