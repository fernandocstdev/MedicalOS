import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function StudyOrderNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-16 text-center">
      <p className="text-muted-foreground">Esta orden no existe, se canceló o no puedes verla.</p>
      <Button asChild variant="outline"><Link href="/estudios">Volver a Estudios pendientes</Link></Button>
    </div>
  );
}
