import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function PatientNotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
        <p className="text-muted-foreground">Este paciente no existe o fue dado de baja.</p>
        <Button asChild variant="outline"><Link href="/pacientes">Volver a pacientes</Link></Button>
      </CardContent>
    </Card>
  );
}
